const API_BASE = "https://pokeapi.co/api/v2";

const searchForm = document.getElementById("searchForm");
const pokemonInput = document.getElementById("pokemonInput");
const searchButton = document.getElementById("btn");
const searchStatus = document.getElementById("searchStatus");
const themeToggle = document.getElementById("themeToggle");
const themeIcon = document.getElementById("themeIcon");
const themeLabel = document.getElementById("themeLabel");

const pokemonImage = document.getElementById("pokemonImage");
const artPlaceholder = document.getElementById("artPlaceholder");
const pokemonNumber = document.getElementById("pokemonNumber");
const pokemonName = document.getElementById("pokemonName");
const pokemonSubtitle = document.getElementById("pokemonSubtitle");
const typeList = document.getElementById("typeList");
const abilitiesList = document.getElementById("abilitiesList");
const evolutionList = document.getElementById("evolutionList");
const matchupsList = document.getElementById("matchupsList");
const habitatList = document.getElementById("habitatList");

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (searchButton.disabled) return;
  const query = pokemonInput.value.trim().toLowerCase();
  if (!query) {
    searchStatus.textContent = "Enter a Pokémon name or number to search.";
    searchStatus.dataset.state = "error";
    return;
  }
  loadPokemon(query);
});

themeToggle.addEventListener("click", () => {
  const nextTheme = document.body.dataset.theme === "dark" ? "light" : "dark";
  setTheme(nextTheme);
  localStorage.setItem("pokedex-theme", nextTheme);
});

function setTheme(theme) {
  document.body.dataset.theme = theme;
  const isDark = theme === "dark";
  themeIcon.textContent = isDark ? "☀" : "☾";
  themeLabel.textContent = isDark ? "Light mode" : "Dark mode";
  themeToggle.setAttribute(
    "aria-label",
    `Switch to ${isDark ? "light" : "dark"} mode`,
  );
}

const savedTheme = localStorage.getItem("pokedex-theme");
const preferredTheme =
  savedTheme || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
setTheme(preferredTheme);

async function fetchJSON(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`PokéAPI request failed (${response.status})`);
  }
  return response.json();
}

async function loadPokemon(query) {
  searchButton.disabled = true;
  searchStatus.dataset.state = "loading";
  searchStatus.textContent = "Searching the Pokédex…";

  try {
    const pokemon = await fetchJSON(`${API_BASE}/pokemon/${encodeURIComponent(query)}`);
    renderPokemon(pokemon);
    pokemonInput.value = "";
    searchStatus.dataset.state = "success";
    searchStatus.textContent = `Showing ${capitalize(pokemon.name)}.`;

    showSectionError(abilitiesList, "Loading abilities…");
    showSectionError(evolutionList, "Loading evolution line…");
    showSectionError(matchupsList, "Loading type matchups…");
    habitatList.replaceChildren();

    await Promise.all([
      loadAbilities(pokemon),
      loadSpeciesDetails(pokemon),
      loadMatchups(pokemon),
      loadLocations(pokemon),
    ]);
  } catch (error) {
    console.error("Could not load Pokémon:", error);
    searchStatus.dataset.state = "error";
    searchStatus.textContent =
      "Couldn't find that Pokémon or reach PokéAPI. Check the name and try again.";
  } finally {
    searchButton.disabled = false;
  }
}

function renderPokemon(pokemon) {
  pokemonName.textContent = capitalize(pokemon.name);
  pokemonNumber.textContent = `POKÉDEX ENTRY  #${String(pokemon.id).padStart(3, "0")}`;
  pokemonSubtitle.textContent = `Height ${formatMeasure(pokemon.height / 10, "m")} · Weight ${formatMeasure(pokemon.weight / 10, "kg")}`;
  typeList.replaceChildren();

  for (const item of pokemon.types) {
    const badge = document.createElement("span");
    badge.className = "type-badge";
    badge.dataset.type = item.type.name;
    badge.textContent = item.type.name;
    typeList.append(badge);
  }

  const sprite =
    pokemon.sprites.other?.["official-artwork"]?.front_default ||
    pokemon.sprites.front_default;
  if (sprite) {
    pokemonImage.src = sprite;
    pokemonImage.alt = `Artwork of ${pokemon.name}`;
    pokemonImage.hidden = false;
    artPlaceholder.hidden = true;
    pokemonImage.onerror = () => {
      pokemonImage.hidden = true;
      artPlaceholder.hidden = false;
    };
  } else {
    pokemonImage.removeAttribute("src");
    pokemonImage.alt = "";
    pokemonImage.hidden = true;
    artPlaceholder.hidden = false;
  }
}

async function loadAbilities(pokemon) {
  try {
    const abilities = await Promise.all(
      pokemon.abilities.map(async ({ ability, is_hidden }) => {
        const detail = await fetchJSON(ability.url);
        const englishEntry =
          detail.effect_entries.find((entry) => entry.language.name === "en") ||
          detail.effect_entries[0];
        return {
          name: ability.name,
          isHidden: is_hidden,
          description: englishEntry?.short_effect || englishEntry?.effect || "No description is available.",
        };
      }),
    );

    const list = document.createElement("div");
    list.className = "ability-list";
    for (const ability of abilities) {
      const item = document.createElement("details");
      item.className = "ability-item";
      const summary = document.createElement("summary");
      summary.append(document.createTextNode(ability.name.replaceAll("-", " ")));
      if (ability.isHidden) {
        const hiddenLabel = document.createElement("span");
        hiddenLabel.className = "hidden-label";
        hiddenLabel.textContent = "Hidden";
        summary.append(hiddenLabel);
      }
      const description = document.createElement("p");
      description.textContent = ability.description;
      item.append(summary, description);
      list.append(item);
    }
    abilitiesList.replaceChildren(list);
  } catch (error) {
    console.error("Could not load abilities:", error);
    showSectionError(abilitiesList, "Ability details couldn't be loaded.");
  }
}

async function loadSpeciesDetails(pokemon) {
  try {
    const species = await fetchJSON(pokemon.species.url);
    const evolution = await fetchJSON(species.evolution_chain.url);
    renderEvolution(evolution.chain);

    const habitatName = species.habitat?.name
      ? capitalize(species.habitat.name.replaceAll("-", " "))
      : "Not listed in PokéAPI";
    const groups = [
      createTextGroup("Pokédex habitat", habitatName),
      createTextGroup(
        "Species",
        species.genera.find((entry) => entry.language.name === "en")?.genus ||
          "Species classification unavailable",
      ),
    ];
    habitatList.append(...groups);
  } catch (error) {
    console.error("Could not load species details:", error);
    showSectionError(evolutionList, "Evolution details couldn't be loaded.");
    const note = document.createElement("p");
    note.className = "empty-state";
    note.textContent = "Habitat details couldn't be loaded.";
    habitatList.append(note);
  }
}

function renderEvolution(chain) {
  const stages = [];
  let current = [chain];
  while (current.length) {
    stages.push(current.map((item) => item.species.name));
    current = current.flatMap((item) => item.evolves_to);
  }

  const container = document.createElement("div");
  container.className = "evolution-stages";
  stages.forEach((stage, index) => {
    if (index > 0) {
      const arrow = document.createElement("span");
      arrow.className = "evolution-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "↓ evolves into";
      container.append(arrow);
    }
    const row = document.createElement("div");
    row.className = "evolution-stage";
    for (const name of stage) {
      const label = document.createElement("span");
      label.className = "evolution-name";
      label.textContent = name.replaceAll("-", " ");
      row.append(label);
    }
    container.append(row);
  });

  evolutionList.replaceChildren(container);
}

async function loadMatchups(pokemon) {
  try {
    const types = await Promise.all(
      pokemon.types.map(({ type }) => fetchJSON(type.url)),
    );
    const allTypeNames = new Set();
    const multipliers = new Map();

    for (const type of types) {
      const relations = type.damage_relations;
      for (const relation of [
        "double_damage_from",
        "half_damage_from",
        "no_damage_from",
      ]) {
        for (const attackType of relations[relation]) {
          allTypeNames.add(attackType.name);
        }
      }
    }

    for (const name of allTypeNames) {
      let factor = 1;
      for (const type of types) {
        const relations = type.damage_relations;
        if (hasType(relations.double_damage_from, name)) factor *= 2;
        if (hasType(relations.half_damage_from, name)) factor *= 0.5;
        if (hasType(relations.no_damage_from, name)) factor = 0;
      }
      multipliers.set(name, factor);
    }

    const weaknesses = [...multipliers].filter(([, factor]) => factor > 1);
    const resistances = [...multipliers].filter(([, factor]) => factor > 0 && factor < 1);
    const immunities = [...multipliers].filter(([, factor]) => factor === 0);
    const strengths = new Map();
    for (const type of types) {
      for (const target of type.damage_relations.double_damage_to) {
        strengths.set(target.name, "2× damage");
      }
    }

    matchupsList.replaceChildren(
      createMatchupGroup("Weak to", weaknesses, "weak"),
      createMatchupGroup("Resists", resistances, "resist"),
      createMatchupGroup("Immune to", immunities, "immune"),
      createMatchupGroup("Strong against", [...strengths], "tag"),
    );
  } catch (error) {
    console.error("Could not load type matchups:", error);
    showSectionError(matchupsList, "Type matchups couldn't be loaded.");
  }
}

async function loadLocations(pokemon) {
  try {
    const locations = await fetchJSON(pokemon.location_area_encounters);
    const group = document.createElement("div");
    group.className = "habitat-group";
    const heading = document.createElement("h3");
    heading.textContent = "Encounter areas";
    group.append(heading);

    if (!locations.length) {
      const text = document.createElement("p");
      text.className = "empty-state";
      text.textContent = "No encounter locations are listed for this Pokémon.";
      group.append(text);
    } else {
      const list = document.createElement("ul");
      list.className = "location-list";
      for (const location of locations.slice(0, 8)) {
        const item = document.createElement("li");
        item.textContent = location.location_area.name.replaceAll("-", " ");
        list.append(item);
      }
      group.append(list);
      if (locations.length > 8) {
        const note = document.createElement("p");
        note.className = "fine-print";
        note.textContent = `Showing 8 of ${locations.length} encounter areas.`;
        group.append(note);
      }
    }
    habitatList.append(group);
  } catch (error) {
    console.error("Could not load encounter locations:", error);
    const note = document.createElement("p");
    note.className = "fine-print";
    note.textContent = "Encounter locations couldn't be loaded.";
    habitatList.append(note);
  }
}

function createMatchupGroup(title, entries, tagClass) {
  const group = document.createElement("div");
  group.className = "matchup-group";
  const heading = document.createElement("h3");
  heading.textContent = title;
  group.append(heading);

  if (!entries.length) {
    const empty = document.createElement("span");
    empty.className = "empty-state";
    empty.textContent = "None";
    group.append(empty);
    return group;
  }

  const tags = document.createElement("div");
  tags.className = "tag-list";
  for (const [name, factor] of entries) {
    const tag = document.createElement("span");
    tag.className = `tag ${tagClass}`;
    const description =
      typeof factor === "number" ? `${factor}× damage` : factor;
    tag.textContent = `${name} · ${description}`;
    tags.append(tag);
  }
  group.append(tags);
  return group;
}

function createTextGroup(title, value) {
  const group = document.createElement("div");
  group.className = "habitat-group";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const text = document.createElement("p");
  text.textContent = value;
  group.append(heading, text);
  return group;
}

function showSectionError(container, message) {
  const text = document.createElement("p");
  text.className = "empty-state";
  text.textContent = message;
  container.replaceChildren(text);
}

function hasType(typeList, name) {
  return typeList.some((type) => type.name === name);
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatMeasure(value, unit) {
  return `${Number.isInteger(value) ? value : value.toFixed(1)} ${unit}`;
}