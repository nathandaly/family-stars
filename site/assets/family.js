"use strict";

// A local edit can change people, captions and places. Media keys, URLs and
// dates always come from the Blood build, including in a signed viewer.
function setupFamily(cards, onChange) {
  const dialog = $("#familySettings");
  const form = $("#familyForm");
  const members = $("#members");
  const choice = $("#filmChoice");
  const filmTitle = $("#filmTitle");
  const filmPlace = $("#filmPlace");
  const tags = $("#inFilm");
  const message = $("#saveError");
  const key = "little-orbits:family:" + location.pathname;
  const palette = ["#be98fc", "#ff9dc8", "#83e3dc", "#ffd58e", "#93bcff", "#efadff"];
  const dates = cards.map(card => card.querySelector("time").textContent);
  const base = {
    family: JSON.parse(document.body.dataset.family),
    memories: cards.map(card => ({
      id: card.dataset.id,
      title: card.querySelector(".title").textContent,
      date: card.querySelector("time").dateTime,
      seconds: Number(card.dataset.seconds),
      people: card.dataset.people.split(" ").filter(Boolean),
      location: card.dataset.location
    }))
  };
  let settings = base;
  let draft;
  let index;

  function apply({family, memories}) {
    const names = family.members.map(member => member.name.trim());
    const heading = family.title.trim() || (names.length === 1 ? names[0] :
      names.slice(0, -1).join(", ") + " & " + names.at(-1));
    const h1 = $("h1");
    h1.replaceChildren();
    for (const part of heading.split(/( & )/)) {
      if (part === " & ") {
        const amp = document.createElement("em");
        amp.textContent = "&";
        h1.append(" ", amp, " ");
      } else h1.append(part);
    }
    h1.classList.toggle("longTitle", heading.length > 20);
    document.title = heading + " · Little Orbits";
    $("#familyLabel").textContent = ["Our family archive", family.location.trim()].filter(Boolean).join(" · ");

    const filters = $(".filters");
    filters.replaceChildren(filters.firstElementChild);
    const colours = new Map();
    family.members.forEach((member, i) => {
      const button = document.createElement("button");
      const accent = palette[i % palette.length];
      colours.set(member.id, accent);
      button.className = "glass";
      button.dataset.person = member.id;
      button.style.setProperty("--accent", accent);
      button.textContent = member.name;
      button.title = [member.name, member.age == null ? "" : "Age " + member.age, member.gender, member.location]
        .filter(Boolean).join(" · ");
      filters.append(button);
    });
    cards.forEach((card, i) => {
      const {people, title, location} = memories[i];
      card.dataset.people = people.join(" ");
      card.dataset.location = location;
      const colour = people.length === 1 ? colours.get(people[0]) : null;
      if (colour) card.style.setProperty("--shine", colour);
      else card.style.removeProperty("--shine");
      const when = [dates[i], location].filter(Boolean).join(" · ");
      card.querySelector(".title").textContent = title;
      card.querySelector("time").textContent = when;
      card.querySelector(".preview").setAttribute("aria-label", "Play " + title + ", " + when);
      card.querySelector(".heart").setAttribute("aria-label", "Favourite " + title);
    });
  }

  // A replaced file at the same URL takes precedence over stale local edits.
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && saved.source === JSON.stringify(base)) {
      apply(saved.value);
      settings = saved.value;
    }
  } catch { /* The archive also works when local storage is unavailable. */ }
  if (settings === base) apply(base);

  function showTags() {
    tags.replaceChildren();
    const memory = draft.memories[index];
    for (const {id, name} of draft.family.members) {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = id;
      box.checked = memory.people.includes(id);
      box.onchange = () => {
        memory.people = [...tags.querySelectorAll(":checked")].map(input => input.value);
      };
      label.append(box, name || "New person");
      tags.append(label);
    }
  }

  function showFilm(i) {
    index = i;
    const memory = draft.memories[i];
    choice.value = String(i);
    filmTitle.value = memory.title;
    filmPlace.value = memory.location;
    showTags();
  }

  choice.onchange = () => showFilm(Number(choice.value));
  filmTitle.oninput = () => {
    const memory = draft.memories[index];
    memory.title = filmTitle.value.trim();
    choice.selectedOptions[0].textContent = dates[index] + " · " + memory.title;
  };
  filmPlace.oninput = () => { draft.memories[index].location = filmPlace.value.trim(); };

  function showMembers() {
    members.replaceChildren();
    for (const member of draft.family.members) {
      const row = $("#memberFields").content.firstElementChild.cloneNode(true);
      const remove = row.querySelector(".remove");
      const labelRemove = () => remove.setAttribute("aria-label", "Remove " + (member.name || "person"));
      for (const input of row.querySelectorAll("input")) {
        input.value = member[input.name] ?? "";
        input.oninput = () => {
          member[input.name] = input.name === "age" ? (input.value ? input.valueAsNumber : null) : input.value.trim();
          if (input.name === "name") {
            labelRemove();
            showTags();
          }
        };
      }
      remove.disabled = draft.family.members.length === 1;
      labelRemove();
      remove.onclick = () => {
        draft.family.members = draft.family.members.filter(m => m.id !== member.id);
        for (const memory of draft.memories) memory.people = memory.people.filter(id => id !== member.id);
        showMembers();
      };
      members.append(row);
    }
    showTags();
  }

  $("#addMember").onclick = () => {
    const used = new Set(draft.family.members.map(m => m.id));
    let n = 1;
    while (used.has("person-" + n)) n++;
    draft.family.members.push({id: "person-" + n, name: "", age: null, gender: "", location: ""});
    showMembers();
    members.lastElementChild.querySelector("input").focus();
  };

  function edit(data) {
    draft = structuredClone(data);
    $("#familyTitle").value = draft.family.title;
    $("#familyPlace").value = draft.family.location;
    message.hidden = true;
    choice.replaceChildren(...draft.memories.map((film, i) => new Option(dates[i] + " · " + film.title, i)));
    showFilm(Math.max(0, cards.indexOf(current)));
    showMembers();
    $(".settingsBody").scrollTop = 0;
  }

  $("#settings").onclick = () => {
    $("#editFilm").open = false;
    edit(settings);
    dialog.showModal();
    syncMotion();
  };
  $("#cancelSettings").onclick = () => dialog.close();
  dialog.addEventListener("close", syncMotion);
  $("#restore").onclick = () => edit(base);

  function error(text) {
    message.textContent = text;
    message.hidden = false;
    message.scrollIntoView({block: "nearest"});
  }

  function valid() {
    message.hidden = true;
    const blank = draft.memories.findIndex(memory => !memory.title.trim());
    if (blank !== -1) {
      $("#editFilm").open = true;
      showFilm(blank);
      filmTitle.focus();
      error("Each memory needs a title.");
      return false;
    }
    if (!form.reportValidity()) return false;
    for (const [i, member] of draft.family.members.entries()) {
      if (!member.name.trim() || (member.age != null && !Number.isSafeInteger(member.age))) {
        members.children[i].querySelector(!member.name.trim() ? "[name=name]" : "[name=age]").focus();
        error("Enter a name and leave the age blank or enter a whole number.");
        return false;
      }
    }
    draft.family.title = $("#familyTitle").value.trim();
    draft.family.location = $("#familyPlace").value.trim();
    return true;
  }

  form.onsubmit = event => {
    event.preventDefault();
    if (!valid()) return;
    try {
      if (JSON.stringify(draft) === JSON.stringify(base)) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify({source: JSON.stringify(base), value: draft}));
    } catch {
      error("This browser can’t save the changes. Download the JSON file to keep them.");
      return;
    }
    settings = draft;
    apply(settings);
    dialog.close();
    onChange();
  };

  $("#download").onclick = () => {
    if (!valid()) return;
    const catalogue = {
      media: document.body.dataset.media,
      featured: $("[data-featured]").dataset.id,
      ...draft
    };
    const file = new Blob([JSON.stringify(catalogue, null, 2) + "\n"], {type: "application/json"});
    const link = document.createElement("a");
    link.download = "family.json";
    link.href = URL.createObjectURL(file);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
}
