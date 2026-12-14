// Three ships the Basis Universal transcoder as UMD in an ESM package.
// The caller copies it alongside its WASM with a .cjs suffix.
import fs = require('node:fs');

interface Ktx2File {
  isValid(): boolean;
  startTranscoding(): boolean;
  getImageTranscodedSizeInBytes(level: number, layer: number, face: number, format: number): number;
  transcodeImage(output: Uint8Array, level: number, layer: number, face: number,
    format: number, flags: number, channel0: number, channel1: number): boolean;
  close(): void;
  delete(): void;
}
interface BasisRuntime {
  initializeBasis(): void;
  KTX2File: new (input: Uint8Array) => Ktx2File;
}
type BasisFactory = () => Promise<BasisRuntime>;

const basis: BasisFactory = require(process.argv[2]);
basis().then(module => {
  module.initializeBasis();
  const file = new module.KTX2File(new Uint8Array(fs.readFileSync(0)));
  try {
    if (!file.isValid() || !file.startTranscoding()) throw Error('Invalid KTX2');
    const rgba = new Uint8Array(file.getImageTranscodedSizeInBytes(0, 0, 0, 13));
    if (!file.transcodeImage(rgba, 0, 0, 0, 13, 0, -1, -1)) throw Error('RGBA decode failed');
    process.stdout.write(rgba);
  } finally {
    file.close();
    file.delete();
  }
});
