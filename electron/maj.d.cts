interface Fichier { url: string; name: string; size: number; sha: string }
type Fetch = (url: string, o?: RequestInit) => Promise<Response>;
declare const maj: {
  newer(a: string, b: string): boolean;
  check(fetch: Fetch, current: string, portable: boolean): Promise<{ update: { version: string; size: number; portable: boolean; page: string } | null; file?: Fichier; error?: string }>;
  download(fetch: Fetch, file: Fichier, dir: string, progress?: (p: number) => void): Promise<string>;
  install(exe: string): unknown; PAGE: string;
};
export = maj;
