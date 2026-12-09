import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resumoDosMotivos } from "./motivos-das-fotos.ts";

test("junta os motivos por acervo e resposta", () => {
  const motivos = [
    "Não baixou https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/500px-X.jpg (429)",
    "Não baixou https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Y.jpg/500px-Y.jpg (429)",
    "Não baixou https://api.openverse.org/v1/images/123/thumb/ (424)",
    "Não baixou https://images.metmuseum.org/CRDImages/ep/original/DT1.jpg (o acervo mandou uma página, não a imagem)",
    "Não converteu https://www.artic.edu/iiif/2/abc/full/1686,/0/default.jpg",
    "fetch failed",
  ];
  assert.equal(
    resumoDosMotivos(motivos),
    "upload.wikimedia.org 429 ×2; api.openverse.org 424; images.metmuseum.org mandou página; www.artic.edu não converteu; fetch failed",
  );
});

test("sem motivo anotado, diz isso", () => {
  assert.equal(resumoDosMotivos([]), "");
  assert.equal(resumoDosMotivos(["   "]), "sem motivo");
});
