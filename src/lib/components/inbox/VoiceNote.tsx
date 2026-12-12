import { useEffect, useRef, useState } from "react";
import { Mic, Play, Square, Trash2 } from "lucide-react";
import { errorText, voiceTypes, voiceBlob } from "./transport";

function Player({ audio, preview = false }: { audio: Blob; preview?: boolean }) {
  const [src, setSrc] = useState("");
  const [failed, fail] = useState(false);
  useEffect(() => {
    const url = URL.createObjectURL(audio);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [audio]);
  return (
    src &&
    (failed ? (
      <a
        className="underline"
        href={src}
        download={"Voice note." + Object.keys(voiceTypes).find((k) => voiceTypes[k] === audio.type)}
      >
        Download voice note
      </a>
    ) : (
      <audio
        className="h-10 w-64 max-w-full"
        aria-label={preview ? "Preview recording" : "Voice note"}
        autoPlay={!preview}
        controls
        src={src}
        onError={() => fail(true)}
      />
    ))
  );
}

export function VoiceNote({ path }: { path: string }) {
  const [audio, setAudio] = useState<Blob>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return audio ? (
    <Player audio={audio} />
  ) : (
    <div>
      <button
        disabled={busy}
        className="flex items-center gap-2 py-2 text-sm font-semibold"
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            setAudio(await voiceBlob(path));
          } catch (e) {
            setError(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Play className="size-5" />
        {busy ? "Loading…" : "Play voice note"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function Recorder({
  onFile,
  onBusy,
  onError,
}: {
  onFile: (f: File) => void;
  onBusy: (v: boolean) => void;
  onError: (text: string) => void;
}) {
  const [phase, setPhase] = useState<"idle" | "asking" | "recording" | "saving">("idle");
  const [seconds, setSeconds] = useState(0);
  const current = useRef<MediaRecorder | null>(null);
  const generation = useRef(0);
  function release() {
    generation.current++;
    const rec = current.current;
    current.current = null;
    if (rec && rec.state !== "inactive") rec.stop();
    rec?.stream.getTracks().forEach((t) => t.stop());
  }
  useEffect(() => () => release(), []);
  useEffect(() => {
    if (phase !== "recording") return;
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 250);
    const stop = setTimeout(finish, 180000);
    return () => {
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [phase]);
  function finish() {
    const rec = current.current;
    if (rec?.state === "recording") {
      setPhase("saving");
      rec.stop();
    }
  }
  function cancel() {
    release();
    setPhase("idle");
    onBusy(false);
  }
  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      onError("Recording requires a browser with microphone support and a secure connection.");
      return;
    }
    const token = ++generation.current;
    setPhase("asking");
    onBusy(true);
    setSeconds(0);
    onError("");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (token !== generation.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
        "audio/webm",
      ].find((t) => MediaRecorder.isTypeSupported(t));
      if (!mimeType) throw new Error("Audio format unavailable");
      const rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 });
      current.current = rec;
      const parts: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      rec.onerror = () => {
        if (token === generation.current) {
          cancel();
          onError("Recording interrupted. Please retry.");
        }
      };
      rec.onstop = () => {
        if (token !== generation.current) return;
        const type = mimeType.split(";")[0]!;
        const suffix = Object.keys(voiceTypes).find((k) => voiceTypes[k] === type);
        const file = new File(parts, "Voice note." + suffix, { type });
        cancel();
        if (file.size && file.size <= 15728640) onFile(file);
        else onError("Recording empty or too large. Try a shorter note.");
      };
      rec.start(1000);
      setPhase("recording");
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (token === generation.current) {
        cancel();
        onError("Cannot record. Check microphone access and browser support.");
      }
    }
  }
  if (phase === "idle")
    return (
      <button
        type="button"
        aria-label="Record voice note"
        title="Record voice note"
        className="grid size-11 place-items-center rounded-full bg-primary/10 text-primary"
        onClick={start}
      >
        <Mic className="size-5" />
      </button>
    );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" aria-label="Cancel recording" onClick={cancel} className="p-2">
        <Trash2 className="size-5" />
      </button>
      <span className="text-xs tabular-nums">
        {phase === "asking"
          ? "Allow microphone access"
          : phase === "saving"
            ? "Preparing…"
            : Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0") + " / 3:00"}
      </span>
      {phase === "recording" && (
        <button
          type="button"
          aria-label="Stop recording"
          className="rounded-full bg-rose-700 p-3 text-white"
          onClick={finish}
        >
          <Square className="size-4 fill-current" />
        </button>
      )}
    </div>
  );
}
export function Preview({ file, remove }: { file: File; remove: () => void }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="min-w-0">
        <Player preview audio={file} />
      </div>
      <button type="button" aria-label="Discard voice note" onClick={remove} className="p-2">
        <Trash2 className="size-5" />
      </button>
    </div>
  );
}
