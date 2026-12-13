export interface Env {
  HOSTS: KVNamespace;
  ENQUIRY_BUFFER: KVNamespace;
  PRIMARY_ORIGIN: string;
  REPLICA_ORIGIN: string;
  API_ORIGIN: string;
}

export interface HostEntry {
  projectId: string;
  releaseId: string;
  snapshotKey: string;
}
