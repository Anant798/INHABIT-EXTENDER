// The pages feature's front door: what app.ts may use. Import "../pages", never a file inside this folder
// (rules §4.1).
export { ASSET_TYPES, assetType, byteRange, type ByteRange } from "./assets";
export { PagesService, type AssetFile, type Page } from "./pages.service";
export { pagesController, type PagesController } from "./pages.controller";
export { pagesRouter } from "./pages.routes";
