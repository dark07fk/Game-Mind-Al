# Local Genshin minimap map assets

Game-Mind-Al can load map layers supplied by the device owner. No third-party
Genshin map tiles are bundled or downloaded by this loader.

## Directory layout

Place the following files together in an app-private directory:

- `manifest.json`
- One color image and one grayscale image for each layer.

Images may be PNG, WebP, JPG, or JPEG. File names must be simple names in the
same directory; subdirectories and path traversal are rejected.

## Manifest format

```json
{
  "schemaVersion": 1,
  "mapId": "my-map-pack",
  "layers": [
    {
      "layerId": "mondstadt-surface",
      "region": "Mondstadt",
      "floor": "surface",
      "scale": 1.0,
      "top": 0.0,
      "left": 0.0,
      "colorFile": "mondstadt-color.webp",
      "grayFile": "mondstadt-gray.webp"
    }
  ]
}
```

The color image must decode as 8-bit BGR and the grayscale image as 8-bit
single-channel data. Both images in a layer must have identical dimensions.
The coordinate metadata (`scale`, `top`, `left`) must come from the same
map coordinate system as the supplied images; placeholder values will produce
meaningless coordinates.

## Current loader limits

- Manifest: at most 64 KiB.
- Layers: 1 to 12.
- Each image file: at most 128 MiB.
- Each image edge: 260 to 4096 pixels.
- Total pixels across loaded layers: at most 12 million.
- Images must be direct children of the selected map directory.

The loader owns the OpenCV Mats it returns. Call `LoadedMapAssets.close()`
when replacing or unloading a map pack.

## Integration status

The manifest parser and bounded image loader exist in
`GenshinMapAssetLoader.kt`. Android's document picker, copying selected files
into app-private storage, user-facing import controls, and connection to the
screen-capture/minimap pipeline are not wired yet.

A successful image load still produces only map layers for candidate matching.
It does not verify the player's marker or world heading and must not unlock
movement by itself.
