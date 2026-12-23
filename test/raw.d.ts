// Vite's `?raw` suffix imports a file as its text. Tests use it to read
// project files (wrangler.toml, worker source) that the Workers runtime has no
// filesystem to open.
declare module "*?raw" {
  const text: string;
  export default text;
}
