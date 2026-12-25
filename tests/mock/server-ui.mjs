// In-memory test double for @minecraft/server-ui 2.0.0 (ActionFormData / ModalFormData).

export const uiState = {
  forms: [],
  /** Optional auto responder: (formRecord) => response | undefined */
  responder: null,
};

function record(kind, player) {
  const rec = { kind, player, titleText: "", bodyText: "", buttons: [], fields: [], submitText: "" };
  rec.promise = new Promise((resolve) => {
    rec._resolve = resolve;
  });
  uiState.forms.push(rec);
  if (uiState.responder) {
    const r = uiState.responder(rec);
    if (r !== undefined) rec._resolve(r);
  }
  return rec;
}

export class ActionFormData {
  constructor() {
    this._rec = null;
  }
  title(text) {
    this._title = String(text);
    return this;
  }
  body(text) {
    this._body = String(text);
    return this;
  }
  button(text, iconPath) {
    this._buttons = this._buttons || [];
    this._buttons.push({ text: String(text), iconPath });
    return this;
  }
  show(player) {
    const rec = record("action", player);
    rec.titleText = this._title || "";
    rec.bodyText = this._body || "";
    rec.buttons = (this._buttons || []).map((b) => b.text);
    rec._buttons = this._buttons || [];
    if (uiState.responder) {
      const r = uiState.responder(rec);
      if (r !== undefined) rec._resolve(r);
    }
    return rec.promise;
  }
}

export class ModalFormData {
  constructor() {
    this._fields = [];
  }
  title(text) {
    this._title = String(text);
    return this;
  }
  slider(label, min, max, step, defaultValue) {
    this._fields.push({ kind: "slider", label, min, max, step, defaultValue });
    return this;
  }
  toggle(label, defaultValue) {
    this._fields.push({ kind: "toggle", label, defaultValue });
    return this;
  }
  textField(label, placeholder, defaultValue) {
    this._fields.push({ kind: "textField", label, placeholder, defaultValue });
    return this;
  }
  dropdown(label, options, defaultValueIndex) {
    this._fields.push({ kind: "dropdown", label, options, defaultValueIndex });
    return this;
  }
  submitButton(text) {
    this._submit = String(text);
    return this;
  }
  show(player) {
    const rec = record("modal", player);
    rec.titleText = this._title || "";
    rec.fields = this._fields;
    rec.submitText = this._submit || "Submit";
    if (uiState.responder) {
      const r = uiState.responder(rec);
      if (r !== undefined) rec._resolve(r);
    }
    return rec.promise;
  }
}

export const __uiMock = {
  get forms() {
    return uiState.forms;
  },
  get lastForm() {
    return uiState.forms[uiState.forms.length - 1];
  },
  /** Answer the most recent still-pending form. */
  answer(response, index = uiState.forms.length - 1) {
    const rec = uiState.forms[index];
    if (!rec) throw new Error("no form to answer");
    rec._resolve(response);
    return rec;
  },
  setResponder(fn) {
    uiState.responder = fn;
  },
  reset() {
    uiState.forms = [];
    uiState.responder = null;
  },
  /** Let resolved promise chains in the add-on run. */
  async flush() {
    await new Promise((r) => setTimeout(r, 0));
  },
};
