// Generated from schema/tile/upload.schema.json by `npm run schema:types`. Don't edit: change the schema and regenerate.

/**
 * The reply to POST /tile-image (a PNG or JPEG of one tile, 10 MB at most), 200: the picture's version. The picture is kept in memory only, until the next upload, end-session or a restart; nothing changes in the room until a tile message turns it on. Errors: 413 (over 10 MB) and 415 (not a PNG or JPEG, by its type or its first bytes), as common/error.schema.json.
 */
export interface TileUpload {
  /**
   * The picture's version, counting uploads since the server started.
   */
  v: number;
}
