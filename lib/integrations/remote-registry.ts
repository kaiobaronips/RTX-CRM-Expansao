import type { RemoteLeadConnector } from "@/lib/integrations/types";
import { rdStationConnector } from "@/lib/integrations/rdstation-connector";

export const REMOTE_CONNECTORS: RemoteLeadConnector[] = [rdStationConnector];

export function getRemoteConnector(key: string): RemoteLeadConnector | undefined {
  return REMOTE_CONNECTORS.find((c) => c.key === key);
}
