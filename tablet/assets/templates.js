(() => {
  const categories = [
    "tap", "commode", "washbasin", "showerhead", "walltile", "lighting",
    "tapfinish", "showerheadfinish", "commodefinish", "commodelidfinish",
    "washbasinfinish", "screenfinish",
  ];
  const dialog = document.getElementById("saveTemplateDialog");
  const openButton = document.getElementById("saveTemplateButton");
  const form = document.getElementById("saveTemplateForm");
  const nameInput = document.getElementById("saveTemplateName");
  const status = document.getElementById("saveTemplateStatus");
  const submit = document.getElementById("saveTemplateSubmit");
  const retry = document.getElementById("saveTemplateRetry");
  const cancel = document.getElementById("saveTemplateCancel");
  if (!(dialog instanceof HTMLDialogElement) || !(form instanceof HTMLFormElement) ||
      !(nameInput instanceof HTMLInputElement) || !(status instanceof HTMLElement) ||
      !(submit instanceof HTMLButtonElement) || !(retry instanceof HTMLButtonElement) ||
      !(cancel instanceof HTMLButtonElement) || !(openButton instanceof HTMLButtonElement)) return;

  let busy = false;
  let savedTemplateId = null;

  function setBusy(value) {
    busy = value;
    submit.disabled = value || savedTemplateId !== null;
    retry.disabled = value;
    openButton.disabled = value;
  }

  async function requestJson(url, options) {
    const response = await fetch(url, options);
    let body;
    try { body = await response.json(); } catch { body = null; }
    if (!response.ok) {
      const message = body && typeof body.error === "string" ? body.error : `Request failed (${response.status}).`;
      throw new Error(message);
    }
    return body;
  }

  function currentChoices() {
    if (!CATALOGUE || typeof CATALOGUE !== "object") throw new Error("The catalogue is still loading. Try again in a moment.");
    if (!planConfig || typeof planConfig !== "object") throw new Error("The current room selection is unavailable.");
    const choices = {};
    for (const category of categories) {
      const options = CATALOGUE[category];
      if (!Array.isArray(options) || options.length === 0) throw new Error(`Catalogue options for ${category} are unavailable.`);
      const selected = planConfig[category] === undefined ? options[0].value : planConfig[category];
      if (typeof selected !== "string" || !options.some((option) => option && option.value === selected)) {
        throw new Error(`The current ${category} selection is not in the catalogue. Select it again and retry.`);
      }
      choices[category] = selected;
    }
    return choices;
  }

  async function queuePublication() {
    if (!savedTemplateId) return;
    setBusy(true);
    status.textContent = "Template saved locally. Queueing publication for Showcase…";
    try {
      const result = await requestJson(`/templates/${encodeURIComponent(savedTemplateId)}/publish`, { method: "POST" });
      if (!result || result.state !== "queued") throw new Error("The server did not confirm the publication queue.");
      status.textContent = "Saved locally. Publication is queued for Showcase.";
      retry.hidden = true;
    } catch (error) {
      status.textContent = `Saved locally; publication is still pending. ${error instanceof Error ? error.message : "Check the connection and retry."}`;
      retry.hidden = false;
    } finally {
      setBusy(false);
    }
  }

  openButton.addEventListener("click", () => {
    if (busy) return;
    savedTemplateId = null;
    nameInput.value = "";
    status.textContent = "";
    retry.hidden = true;
    submit.disabled = false;
    dialog.showModal();
    nameInput.focus();
  });

  cancel.addEventListener("click", () => { if (!busy) dialog.close(); });
  retry.addEventListener("click", () => { if (!busy) void queuePublication(); });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || savedTemplateId) return;
    const name = nameInput.value.trim();
    if (!name || name.length > 120) {
      status.textContent = "Enter a template name between 1 and 120 characters.";
      nameInput.focus();
      return;
    }
    let choices;
    try {
      choices = currentChoices();
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "The current room selection could not be read.";
      return;
    }

    setBusy(true);
    status.textContent = "Saving this design to the store…";
    try {
      const template = await requestJson("/templates", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ name, choices }),
      });
      if (!template || typeof template.id !== "string" || !template.id) throw new Error("The server saved the template but returned an invalid response.");
      savedTemplateId = template.id;
      await queuePublication();
    } catch (error) {
      status.textContent = `Could not save locally. ${error instanceof Error ? error.message : "Check the connection and try again."}`;
      setBusy(false);
    }
  });
})();
