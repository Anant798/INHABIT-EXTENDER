// The pages feature's front door: what app.ts may use. Import "../pages", never a file inside this folder
// (rules §4.1).
export { ASSET_TYPES, assetType, byteRange, type ByteRange } from "./assets";
export { PagesService, type AssetFile, type Page, type PagesDirs } from "./pages.service";
export { pagesController, NOT_BUILT, type PagesController } from "./pages.controller";
export { tvPagePolicy } from "./csp";
export { pagesRouter } from "./pages.routes";
