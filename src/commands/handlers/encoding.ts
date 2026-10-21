import encodings from "../../../shared/encodings.json";
import { commands, type CommandId } from "../registry";
import { currentDocument, makeDocument, useDocuments } from "../../state/documents";
import { checkEncoding, readFile } from "../../platform/ipc";
import { withFileOperation } from "./file";
import { approveBatch } from "./close";
import { useUI } from "../../state/ui";

export { encodings };
export function setupEncodingCommands() {
  for (const option of encodings) for (const mode of ["set", "convert"] as const) {
    commands.register(`encoding.${mode}.${option.id}` as CommandId, {
      enabled: () => !useUI.getState().busy && !!useDocuments.getState().document,
      run: () => withFileOperation(async () => {
        const document = currentDocument();
        if (mode === "set" && document.path) {
          if (!(await approveBatch([document.id]))) return;
          const { text, metadata } = await readFile(document.path, option.encoding, option.bom);
          const replacement = makeDocument(text);
          useDocuments.getState().patch(document.id, { state: replacement.state, savedDoc: replacement.savedDoc, isDirty: false, metadataDirty: false, ...metadata });
        } else {
          const encoding = await checkEncoding({ path: document.path ?? "", encoding: option.encoding, bom: option.bom, eol: document.eol, hadErrors: false }, document.state.doc.toString());
          useDocuments.getState().patch(document.id, { encoding, bom: option.bom, isDirty: true, metadataDirty: true,
            savedFormat: document.savedFormat ?? { encoding: document.encoding, bom: document.bom, eol: document.eol } });
        }
      }),
    });
  }
}