/** Fetches a JSON file the app ships with, such as an area's map data. */
export async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`GET ${url} answered ${response.status} ${response.statusText}`)
  }
  return (await response.json()) as unknown
}
