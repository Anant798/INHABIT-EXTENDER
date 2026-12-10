// The catalogue feature's front door: what other features and app.ts may use. Import "../catalogue", never
// a file inside this folder (rules §4.1).
export type { Catalogue, CatalogueOption } from "../generated/catalogue/catalogue";
export type { Mockups } from "../generated/catalogue/mockups";
export { CATEGORIES, NAMES, isFinish, type Category } from "./categories";
export { CATALOGUE, MOCKUPS, OPTIONS, optionName, modelNumber } from "./catalogue.service";
export { catalogueRouter } from "./catalogue.routes";
