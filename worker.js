import { read, months, moves } from "./parse.js?v=88e8c82f";
import { readPhotos, readPlaces, photoMoves, photoMonths } from "./photos.js?v=88e8c82f";

let src = null, shots = null;
self.onmessage = async ({ data }) => {
  try {
    if (data.file) {
      let json;
      const text = await data.file.text();
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error("This file couldn't be read. Export it again from your phone and pick the .json file.");
      }
      src = read(json);
      shots = null;
      self.postMessage({ id: data.id, months: months(src) });
    } else if (data.photos || data.places != null) {
      let told = 0;
      const r = data.places != null ? readPlaces(data.places) : await readPhotos(data.photos, (part) => {
        if (part < 1 && Date.now() - told < 100) return;
        told = Date.now();
        self.postMessage({ id: data.id, part });
      });
      if (r.list.length) (shots = r.list), (src = null);
      self.postMessage({ id: data.id, months: photoMonths(r.list), all: r.all, used: r.list.length, undated: r.undated, rough: r.list.filter((q) => q.rough).length });
    } else if (shots) self.postMessage({ id: data.id, ...photoMoves(shots, data.from, data.to, data.privacy, data.skip) });
    else self.postMessage({ id: data.id, ...moves(src, data.from, data.to, data.privacy) });
  } catch (e) {
    self.postMessage({ id: data.id, error: e.message });
  }
};
