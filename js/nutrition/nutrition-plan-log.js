const planDiaryMeals = {
 colazione: "colazione", spuntino: "spuntino1", pranzo: "pranzo",
 merenda: "spuntino2", cena: "cena"
};

function normalizePlanFood(name){
 return name.replace(/^\(C\)\s*/i, "").normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function getPlanFoodMatch(name){
 const nameKey = normalizePlanFood(name);
 const knownNames = {fiocchidimaiscornflakes:"cornflakes", parmigiano:"parmigianoreggianodop"};
 const searchKey = knownNames[nameKey] ?? nameKey;
 const matches = [...readCustomNutritionFoods(), ...nutritionDatabase].filter(food=>
  [food.name, ...(food.aliases ?? [])].some(label=>normalizePlanFood(label) === searchKey)
 );
 return matches.length === 1 ? matches[0] : null;
}

function quantityInGrams(quantity){
 const match = /^(\d+(?:[.,]\d+)?)\s*g$/i.exec(quantity.trim());
 return match ? Number(match[1].replace(",", ".")) : "";
}

function planLogRecords(log){
 if(Array.isArray(log)) return log.map(entry=>({entry, meal:entry?.meal}));
 return Object.entries(log).flatMap(([meal, entries])=>
  Array.isArray(entries) ? entries.map(entry=>({entry,meal})) : []
 );
}

function mergeNutritionPlanLog(log, date, planDay, portions, title){
 const records = planLogRecords(log).flatMap(record=>{
  const {entry} = record;
  if(!entry?.planLog || nutritionEntryDay(entry) !== date) return [record];
  if(!entry.planLog.reused) return [];
  const {planLog, ...original} = entry;
  return [{...record, entry:original}];
 });

 for(const {row, entry} of portions){
  const metadata = {day:planDay, title, key:row.key, choice:row.choice, extra:row.extra};
  const match = records.find(record=>record.entry && !record.entry.planLog
   && record.meal === entry.meal && nutritionEntryDay(record.entry) === date
   && record.entry.foodId === entry.foodId
   && Number(record.entry.grams ?? record.entry.quantity) === entry.grams
  );

  if(match){
   match.entry = {...match.entry, planLog:{...metadata,reused:true}};
  }else{
   records.push({meal:entry.meal, entry:{...entry, planLog:metadata}});
  }
 }

 if(Array.isArray(log)) return records.map(record=>record.entry);

 const updated = {...log};
 Object.keys(updated).filter(meal=>Array.isArray(updated[meal])).forEach(meal=>updated[meal]=[]);
 records.forEach(({meal,entry})=>(updated[meal] ??= []).push(entry));
 return updated;
}

function openNutritionPlanLog(day, title){
 const content = document.getElementById("content");
 let date = nutritionSelectedDate ?? nutritionDateKey();
 const previous = planLogRecords(readNutritionLog()).map(record=>record.entry)
  .filter(entry=>entry?.planLog?.day === day.number && entry.planLog.title === title && nutritionEntryDay(entry) === date);

 const selectedFromCatalog = id=>[...readCustomNutritionFoods(), ...nutritionDatabase].find(food=>food.id === id) ?? null;
 const planning = readNutritionPlanTools(title);
 const rows = Object.entries(day.meals).flatMap(([meal, foods])=>foods.map((option,index)=>{
  const key = `${meal}-${index}`;
  const options = [option, ...(option.alternatives ?? [])];
  const saved = previous.find(entry=>entry.planLog.key === key);
  const choice = previous.length ? (saved?.planLog.choice ?? -1)
   : getPlannedFoodChoice(planning,day,meal,index,options);
  const selected = options[choice];
  return {key, meal, options, choice, extra:false, savedFoodId:saved?.foodId,
   grams:saved?.grams ?? saved?.quantity ?? (selected ? quantityInGrams(selected.quantity) : ""),
   food:saved ? selectedFromCatalog(saved.foodId) : selected ? getPlanFoodMatch(selected.name) : null};
 }));

 previous.filter(entry=>entry.planLog.extra).forEach(entry=>{
  const meal = Object.keys(planDiaryMeals).find(key=>planDiaryMeals[key] === entry.meal);
  if(meal) rows.push({key:entry.planLog.key, meal, choice:0, extra:true, grams:entry.grams,
   savedFoodId:entry.foodId, food:selectedFromCatalog(entry.foodId)});
 });

 function resolveMissingFood(row){
  if(row.food || row.choice < 0) return false;
  const option = row.options?.[row.choice];
  row.food = row.savedFoodId
   ? selectedFromCatalog(row.savedFoodId) : option ? getPlanFoodMatch(option.name) : null;
  return Boolean(row.food);
 }

 function render(){
  if(nutritionReady) rows.forEach(resolveMissingFood);
  content.innerHTML = `
   <section class="nutritionDietScreen">
    <button type="button" class="nutritionDietBack" id="planLogBack">‹ La mia dieta</button>
    <div class="titleBox">
     <h2>Hai terminato il giorno ${day.number}?</h2>
     <p>Indica cosa hai mangiato e controlla i totali prima di registrare la giornata.</p>
     <label for="planLogDate">Data nel diario</label>
     <input id="planLogDate" type="date" value="${date}" max="${nutritionDateKey()}" required>
    </div>
    ${Object.entries(nutritionPlanMeals).map(([meal,label])=>`
     <details class="planLogMeal" data-log-meal="${meal}" ${meal === "colazione" ? "open" : ""}>
      <summary>${label}</summary>
      <div class="planLogRows"></div>
      <button type="button" class="planLogAction" data-log-extra="${meal}">+ Aggiungi extra</button>
     </details>
    `).join("")}
    <footer class="planLogSummary">
     <h3>Totale della selezione</h3>
     <p id="planLogTotals" aria-live="polite"></p>
     <p id="planLogStatus" role="status"></p>
     <button type="button" class="backupButton" id="savePlanLog">Sì, registra la giornata</button>
    </footer>
    <dialog id="planLogPicker" class="nutritionDietPreview">
     <h3 id="planLogPickerTitle">Scegli un alimento</h3>
     <label for="planLogSearch">Cerca nel catalogo</label>
     <input id="planLogSearch" type="search" enterkeyhint="done">
     <div id="planLogResults"></div>
     <button id="planLogManual" type="button" class="backupButton">Inserisci alimento manualmente</button>
     <form method="dialog"><button class="backupButton">Chiudi</button></form>
    </dialog>
   </section>
  `;

  const rowGroups = content.querySelectorAll(".planLogMeal");
  rowGroups.forEach(group=>{
   group.querySelector(".planLogRows").innerHTML = rows
    .filter(row=>row.meal === group.dataset.logMeal)
    .map(renderPlanLogRow).join("");
  });

  content.querySelector("#planLogBack").addEventListener("click",openNutritionDiet);
  content.querySelector("#planLogDate").addEventListener("change",event=>{
   if(event.target.validity.valid) date = event.target.value;
   updatePlanLogSummary();
  });
  content.querySelector("#savePlanLog").addEventListener("click",save);

  rowGroups.forEach(group=>{
   group.addEventListener("change", event=>{
    const row = rows.find(item=>item.key === event.target.closest("[data-log-row]")?.dataset.logRow);
    if(!row || !event.target.matches("select")) return;
    row.choice = Number(event.target.value);
    const option = row.options[row.choice];
    row.savedFoodId = undefined;
    row.grams = option ? quantityInGrams(option.quantity) : "";
    row.food = option ? getPlanFoodMatch(option.name) : null;
    refreshRow(row);
   });

   group.addEventListener("input", event=>{
    if(!event.target.matches(".planLogGrams")) return;
    const row = rows.find(item=>item.key === event.target.closest("[data-log-row]").dataset.logRow);
    row.grams = event.target.valueAsNumber;
    updatePlanLogSummary();
   });

   group.addEventListener("click",event=>{
    const button = event.target.closest("button");
    if(!button) return;
    if(button.dataset.logExtra){
     chooseFood(button.dataset.logExtra);
     return;
    }

    const row = rows.find(item=>item.key === button.closest("[data-log-row]")?.dataset.logRow);
    if(!row) return;
    if(button.hasAttribute("data-log-remove")){
     rows.splice(rows.indexOf(row),1);
     button.closest("[data-log-row]").remove();
     updatePlanLogSummary();
    }else{
     chooseFood(row.meal,row);
    }
   });
  });

  updatePlanLogSummary();
 }

 function refreshRow(row){
  content.querySelector(`[data-log-row="${row.key}"]`).outerHTML = renderPlanLogRow(row);
  updatePlanLogSummary();
 }

 function chooseFood(meal, row){
  const dialog = content.querySelector("#planLogPicker");
  const input = dialog.querySelector("#planLogSearch");
  const results = dialog.querySelector("#planLogResults");
  const option = row?.options?.[row.choice];
  input.value = option?.name ?? "";

  function select(food){
   if(row){
    row.food = food;
    row.savedFoodId = food.id;
   }else{
    rows.push({key:"extra-"+crypto.randomUUID(), meal, choice:0, extra:true, grams:"", food});
   }
  }

  function showResults(){
   if(!dialog.isConnected || !dialog.open) return;
   const foods = searchNutritionFood(input.value);
   results.replaceChildren(...foods.map(food=>{
    const button = document.createElement("button");
    button.type = "button";
    button.className = "planLogAction";
    button.textContent = nutritionFoodLabel(food);
    button.addEventListener("click",()=>{
     select(food);
     dialog.close();
     if(row){
      refreshRow(row);
     }else{
      const extra = rows.at(-1);
      content.querySelector(`[data-log-meal="${meal}"] .planLogRows`).insertAdjacentHTML("beforeend",renderPlanLogRow(extra));
      content.querySelector(`[data-log-row="${extra.key}"] .planLogGrams`).focus();
      updatePlanLogSummary();
     }
    });
    return button;
   }));
   if(!foods.length && input.value.trim()){
    results.textContent = nutritionReady ? "Nessun alimento trovato."
     : nutritionLoadFailed ? "Catalogo non disponibile." : "Caricamento del catalogo…";
   }
  }

  dialog.querySelector("#planLogManual").onclick = ()=>{
   const name = input.value.trim();
   dialog.close();
   const goBack = ()=>{
    render();
    const group = content.querySelector(`[data-log-meal="${meal}"]`);
    group.open = true;
    group.scrollIntoView({block:"start"});
   };
   openCustomFoodForm(planDiaryMeals[meal],name,{
    onBack:goBack,
    onSave: food=>{
     select(food);
     goBack();
    },
    day:date
   });
  };
  input.oninput = showResults;
  dialog.showModal();
  showResults();
  if(!nutritionReady) nutritionLoading.then(showResults);
 }

 function buildSelections(){
  const portions = [];
  const pending = [];

  rows.filter(row=>row.choice >= 0).forEach(row=>{
   if(!row.food || !Number.isFinite(row.grams) || row.grams <= 0){
    pending.push(row);
    return;
   }
   const entry = buildNutritionPortion(row.food,planDiaryMeals[row.meal],row.grams,date);
   if(!Object.keys(nutritionMetrics).every(key=>Number.isFinite(entry[key]))){
    pending.push(row);
    return;
   }
   portions.push({row,entry});
  });
  return {portions,pending};
 }

 function updatePlanLogSummary(){
  const {portions,pending} = buildSelections();
  const totals = Object.entries(nutritionMetrics).map(([key,{label,unit}])=>{
   const amount = portions.reduce((sum,{entry})=>sum + entry[key],0);
   return `${label}: ${nutritionNumber.format(amount)} ${unit}`;
  });
  content.querySelector("#planLogTotals").textContent = totals.join(" · ");
  const alreadyLogged = planLogRecords(readNutritionLog()).some(({entry})=>
   entry?.planLog && nutritionEntryDay(entry) === date);
  content.querySelector("#savePlanLog").textContent = alreadyLogged
   ? "Sì, aggiorna la giornata" : "Sì, registra la giornata";
  content.querySelector("#planLogStatus").textContent = pending.length
   ? `Voci da completare: ${pending.length}.`
   : alreadyLogged ? "Le voci del piano per questa data saranno aggiornate. Le altre voci restano nel diario." : "";
 }

 function save(){
  const dateInput = content.querySelector("#planLogDate");
  if(!dateInput.reportValidity()) return;
  date = dateInput.value;
  const {portions,pending} = buildSelections();

  if(pending.length){
   const first = content.querySelector(`[data-log-row="${pending[0].key}"]`);
   first.closest("details").open = true;
   first.querySelector(pending[0].food ? "input" : "button")?.focus();
   toast("Completa le voci o segna «Non mangiato»");
   return;
  }
  if(!portions.length){
   toast("Aggiungi almeno un alimento");
   return;
  }

  try{
   const updated = mergeNutritionPlanLog(readNutritionLog(),date,day.number,portions,title);
   localStorage.setItem("nutritionLog",JSON.stringify(updated));
  }catch(error){
   console.error("Errore durante il salvataggio della giornata:",error);
   toast("Salvataggio non riuscito. Riprova.");
   return;
  }
  openNutrition(date);
  toast(`Giorno ${day.number} registrato ✓`);
 }

 render();
 window.scrollTo(0,0);
 if(!nutritionReady){
  const review = content.querySelector("#savePlanLog");
  nutritionLoading.then(()=>{
   if(!review.isConnected) return;
   rows.filter(resolveMissingFood).forEach(refreshRow);
  });
 }
}

function renderPlanLogRow(row){
 const label = row.extra ? "Extra" : row.options[0].name;
 const grams = Number.isFinite(row.grams) ? row.grams : "";
 return `
  <div class="planLogRow" data-log-row="${row.key}">
   ${row.extra ? "<strong>Extra</strong>" : `
    <select aria-label="${escapeEditValue(label)}">
     ${row.options.map((option,index)=>`<option value="${index}" ${row.choice === index ? "selected" : ""}>
      ${escapeEditValue(option.name)} · ${escapeEditValue(option.quantity)}
     </option>`).join("")}
     <option value="-1" ${row.choice < 0 ? "selected" : ""}>Non mangiato</option>
    </select>
   `}
   ${row.choice < 0 ? "" : `
    <button type="button" class="planLogAction">
     ${row.food ? escapeEditValue(nutritionFoodLabel(row.food)) + " · Cambia" : "Scegli alimento dal catalogo"}
    </button>
    <label class="planLogQuantity">Grammi
     <input class="planLogGrams" type="number" min="0" step="any" inputmode="decimal" value="${grams}">
    </label>
   `}
   ${row.extra ? '<button type="button" class="planLogAction" data-log-remove>Rimuovi extra</button>' : ""}
  </div>
 `;
}
