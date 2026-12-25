// Answer of GET /api/status. The backend is connected whenever it can answer.
export interface Status {
  database: 'connected' | 'disconnected'
}
