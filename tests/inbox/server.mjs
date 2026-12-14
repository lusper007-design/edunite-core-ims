import { build } from "esbuild";
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fixture } from "./database.mjs";
import { identities } from "./identities.mjs";
const here = fileURLToPath(new URL(".", import.meta.url));
export async function start(port = 0, taskFixture) {
  const assets = here + "../../dist/client/assets/";
  const css = readFileSync(assets + readdirSync(assets).find((x) => /^styles-.*css$/.test(x)));
  const result = await build({
    absWorkingDir: here + "../../",
    entryPoints: ["tests/inbox/mode.tsx"],
    bundle: true,
    write: false,
    jsx: "automatic",
    define: { "import.meta.env": "{}" },
    plugins: [
      {
        name: "isolated",
        setup(b) {
          b.onResolve({ filter: /\/AuthSync$/ }, (args) =>
            args.importer === here + "identity.tsx" ? undefined : { path: here + "identity.tsx" },
          );
          b.onResolve(
            {
              filter:
                /integrations\/supabase\/client$|\/use-realtime$|^@tanstack\/react-(start|router)$/,
            },
            () => ({ path: here + "services.ts" }),
          );
          b.onResolve(
            {
              filter:
                /attendance-functions$|auth-middleware$|react-start\/server$|\.(functions|server)(\.ts)?$/,
            },
            (args) => ({ path: args.path, namespace: "fixture" }),
          );
          b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents: `
 const staffId=new URLSearchParams(location.search).get("person")||"Sam"
 const empty=async()=>({staff:[],logs:[],grants:[],records:[],data:[]})
 const roster=()=>["Alex Test","Casey Test","Drew Test"].map((fullName,i)=>({
   fullName,staffId:"QA-"+i,position:"Programme assistant",departmentCode:"VLC",departmentName:"Learning centre",dashboardKey:"staff",dashboardName:"Staff workspace",
   email:"example.long.staff."+i+"@example.invalid",authUserId:"test-"+i,isActive:i!==2,invitationStatus:i===0|| (i===1 && window.testActivated)?"active":"pending"
 }))
 module.exports={
 getEmisDepartmentsFn:empty,getOrgRolesFn:empty,
 getSuperAdminOverviewFn:async()=>({ok:true,staff:roster(),stats:{departments:[],recentAuditEvents:[],accountsAwaitingConfig:0,activeAccounts:18,departmentsCount:0,failedInvitations:0,missingDashboardAssignments:0,pendingInvitations:0,securityWarnings:0,suspendedAccounts:0,totalAuditEvents:0,totalRolesCount:12,totalRosterStaff:18,twoFactorEnrolledCount:0}}),getSuperAdminStaffListFn:async()=>({ok:true,staff:roster()}),getSecurityAuditLogsFn:empty,getEmisAccessGrantsFn:empty,listEmisRecords:async({data})=>JSON.parse(sessionStorage.getItem(staffId+data.recordType)||"[]"),
 saveEmisRecord:async({data})=>{const key=staffId+data.recordType;const rows=JSON.parse(sessionStorage.getItem(key)||"[]");const row={...data,id:data.id||crypto.randomUUID()};sessionStorage.setItem(key,JSON.stringify([...rows.filter(r=>r.id!==row.id),row]));return row},
 getFieldTrainerContext:async()=>({staffId,staffName:staffId,coordinator:{staffId:"Noel",name:"Noel"},isNationalCoordinator:staffId==="Noel",trainers:[]})
 }`,
            loader: "js",
          }));
        },
      },
    ],
  });
  const js = result.outputFiles[0].contents;
  const { db, rpc, as } = await fixture();
  const taskAction = taskFixture && (await taskFixture(db));
  const files = new Map();
  let queue = Promise.resolve();
  async function action({ person, op, payload }) {
    if (!Object.hasOwn(identities, person)) throw Error("Unknown test identity");
    await as(person);
    if (taskAction && op === "emis_task_comment")
      return {
        data: (
          await db.query("select public.emis_task_comment($1,$2,$3::jsonb) as result", [
            payload.p_task,
            payload.p_action,
            JSON.stringify(payload.p_data),
          ])
        ).rows[0].result,
      };
    if (taskAction && op === "emis_notification_action")
      return {
        data: (
          await db.query("select public.emis_notification_action($1,$2,$3) as result", [
            payload.p_action,
            payload.p_id,
            payload.p_before,
          ])
        ).rows[0].result,
      };
    if (taskAction && ["taskRead", "taskWrite", "team", "personalHistory"].includes(op))
      return taskAction(op, payload);
    if (op === "uid") return { data: (await db.query("select auth.uid() id")).rows[0] };
    if (op === "bell") {
      await db.exec("reset role");
      if (payload.write)
        await db.query(
          "update emis_notifications set read_at=now() where recipient_staff_id=$1 and ($2::uuid is null or notification_id=$2)",
          [person, payload.id ?? null],
        );
      const data = (
        await db.query(
          `select * from emis_notifications where recipient_staff_id=$1 ${taskAction ? "and dismissed_batch is null" : ""} order by created_at desc`,
          [person],
        )
      ).rows;
      return { data, count: data.filter((n) => !n.read_at).length };
    }
    if (op === "upload" || op === "download") {
      if (payload.bucket !== "emis-inbox") throw Error("Unknown bucket");
      if (op === "upload") {
        const bytes = Buffer.from(payload.bytes, "base64");
        if (!bytes.length || bytes.length > 15728640) throw Error("Invalid file size");
        await db.query("insert into storage.objects(bucket_id,name) values ('emis-inbox',$1)", [
          payload.path,
        ]);
        files.set(payload.path, bytes);
        return { data: true };
      }
      if (
        !(
          await db.query(
            "select name from storage.objects where bucket_id='emis-inbox' and name=$1",
            [payload.path],
          )
        ).rows.length
      )
        throw Error("Access denied");
      return { data: files.get(payload.path).toString("base64") };
    }
    return { data: await rpc(person, op, payload) };
  }
  const server = createServer(async (req, res) => {
    if (req.headers.host !== new URL(url).host) {
      res.writeHead(403);
      return res.end();
    }
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; connect-src 'self'; media-src blob:; style-src 'unsafe-inline'; img-src data: blob:; frame-ancestors 'none'; form-action 'none'",
    );
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "GET") {
      if (req.url === "/app.js") {
        res.setHeader("Content-Type", "application/javascript");
        return res.end(js);
      }
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      return res.end(
        '<!doctype html><meta name=viewport content="width=device-width"><title>EMIS local test</title><style>' +
          css +
          "</style><div id=root></div><script src=/app.js></script>",
      );
    }
    if (
      req.method !== "POST" ||
      req.url !== "/local" ||
      req.headers.origin !== url ||
      req.headers["content-type"] !== "application/json"
    ) {
      res.writeHead(403);
      return res.end();
    }
    let str = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      str += chunk;
      if (str.length > 22e6) {
        res.writeHead(413);
        return res.end();
      }
    }
    queue = queue
      .then(async () => {
        res.end(JSON.stringify(await action(JSON.parse(str))));
      })
      .catch((e) => res.end(JSON.stringify({ error: { message: e.message, code: e.code } })));
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const url = "http://127.0.0.1:" + server.address().port;
  return {
    url,
    close: async () => {
      server.close();
      await queue;
      await db.close();
    },
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log("Local EMIS test mode", (await start(8744)).url);
