import { ConnectedInbox } from "../inbox/ConnectedInbox";
export function PrivateMessaging() {
  return <ConnectedInbox focus={{ mode: "chat" }} />;
}
