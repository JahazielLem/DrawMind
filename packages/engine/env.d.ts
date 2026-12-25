// Build-time globals the engine source expects (provided by Vite at build time).
interface ImportMetaEnv {
  readonly DEV: boolean;
  readonly PROD: boolean;
  readonly MODE: string;
  readonly PKG_NAME: string;
  readonly PKG_VERSION: string;
  readonly [key: string]: any;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
declare module "*.woff2" {
  const url: string;
  export default url;
}
