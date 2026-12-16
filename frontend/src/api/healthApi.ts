export interface SystemHealth {
  status: string;
  service: string;
  checks?: {
    database: string;
    redis: string;
  };
}

export async function fetchBackendHealth(): Promise<SystemHealth> {
  const response = await fetch('/health/ready', { credentials: 'include' });
  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }
  return (await response.json()) as SystemHealth;
}
