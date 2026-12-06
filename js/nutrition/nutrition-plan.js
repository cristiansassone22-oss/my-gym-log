const nutritionPlanMeals = {
 colazione: "Colazione",
 spuntino: "Spuntino del mattino",
 pranzo: "Pranzo",
 merenda: "Merenda",
 cena: "Cena"
};

const nutritionPlanPanel = `
 <section class="nutritionPlan">
  <div id="nutritionPlanContent"></div>
  <details class="nutritionPlanImport">
   <summary id="nutritionPlanImportLabel">Importa piano dei pasti</summary>
   <form id="nutritionPlanForm">
    <label for="nutritionPlanFile">File del piano (.json)</label>
    <input id="nutritionPlanFile" type="file" accept=".json,application/json" required>
    <button class="backupButton" type="submit">Carica piano</button>
   </form>
  </details>
  <p id="nutritionPlanStatus" role="status"></p>
 </section>
`;

let selectedPlanDay = 1;

function validateNutritionPlan(plan){
 const hasText = value=>typeof value === "string" && value.trim().length > 0;
 const validFood = food=>hasText(food?.name) && hasText(food?.quantity);
 const validDay = (day, index)=>day?.number === index + 1
  && day.meals && typeof day.meals === "object" && !Array.isArray(day.meals)
  && Object.entries(day.meals).every(([key, rows])=>
   Object.hasOwn(nutritionPlanMeals, key) && Array.isArray(rows) && rows.every(food=>
    validFood(food) && (food.alternatives === undefined ||
     Array.isArray(food.alternatives) && food.alternatives.every(validFood))
   )
  );

 return plan?.version === 1 && hasText(plan.title)
  && (plan.note === undefined || typeof plan.note === "string")
  && Array.isArray(plan.days) && plan.days.length > 0 && plan.days.every(validDay);
}

function initNutritionPlan(){
 const section = document.getElementById("nutritionPlanContent");
 const title = document.getElementById("nutritionPlanTitle");
 const form = document.getElementById("nutritionPlanForm");
 const input = document.getElementById("nutritionPlanFile");
 const status = document.getElementById("nutritionPlanStatus");
 const importLabel = document.getElementById("nutritionPlanImportLabel");
 let plan;

 try{
  const saved = JSON.parse(localStorage.getItem("nutritionMealPlanV1"));
  if(validateNutritionPlan(saved)) plan = saved;
 }catch(error){
  console.error("Errore durante l’apertura del piano dei pasti:", error);
 }

 function render(){
  title.textContent = plan?.title ?? "Il tuo piano alimentare";
  importLabel.textContent = plan ? "Cambia piano dei pasti" : "Importa piano dei pasti";

  if(!plan){
   section.innerHTML = "<p>Carica il file del piano per vedere i pasti giorno per giorno.</p>";
   return;
  }

  const day = plan.days[selectedPlanDay - 1] ?? plan.days[0];
  const scrollLeft = section.querySelector(".nutritionPlanDays")?.scrollLeft ?? 0;

  section.innerHTML = `
   <div class="nutritionPlanDays" role="group" aria-label="Giorni del piano">
    ${plan.days.map(item=>`
     <button type="button" data-plan-day="${item.number}" aria-pressed="${item.number === day.number}">
      Giorno ${item.number}
     </button>
    `).join("")}
   </div>
   <div class="nutritionPlanToolTabs" role="group" aria-label="Strumenti della dieta">
    <button id="openPlanShopping" type="button">Lista della spesa</button>
    <button id="openPlanRecipes" type="button">Idee per cucinare</button>
   </div>
   <div class="nutritionPlanDayHeading">
    <h3>Giorno ${day.number}</h3>
    <span>Foto illustrative</span>
   </div>
   ${Object.entries(nutritionPlanMeals).map(([key, label])=>renderNutritionPlanMeal(key, label, day.meals[key])).join("")}
   <button id="reviewPlanDay" type="button" class="backupButton">Hai terminato il giorno ${day.number}?</button>
   ${plan.note ? `<p class="nutritionPlanNote">${escapeEditValue(plan.note)}</p>` : ""}
  `;

  section.querySelector(".nutritionPlanDays").scrollLeft = scrollLeft;
  section.querySelector("#reviewPlanDay").addEventListener("click",()=>openNutritionPlanLog(day, plan.title));
  section.querySelector("#openPlanShopping").addEventListener("click",()=>openNutritionPlanTools(plan,"shopping"));
  section.querySelector("#openPlanRecipes").addEventListener("click",()=>openNutritionPlanTools(plan,"recipes"));
  section.querySelectorAll("[data-plan-day]").forEach(button=>{
   button.addEventListener("click", ()=>{
    selectedPlanDay = Number(button.dataset.planDay);
    render();
    section.querySelector(`[data-plan-day="${selectedPlanDay}"]`).focus({preventScroll:true});
   });
  });
 }

 form.addEventListener("submit", async event=>{
  event.preventDefault();
  const file = input.files[0];
  if(!file) return;

  const submit = form.querySelector("button");
  submit.disabled = true;
  try{
   let imported;
   try{
    imported = JSON.parse(await file.text());
   }catch{
    status.textContent = "Il file non è un piano dei pasti valido.";
    return;
   }
   if(!validateNutritionPlan(imported)){
    status.textContent = "Il file non è un piano dei pasti valido.";
    return;
   }
   localStorage.setItem("nutritionMealPlanV1", JSON.stringify(imported));
   plan = imported;
   selectedPlanDay = 1;
   render();
   input.value = "";
   form.closest("details").open = false;
   status.textContent = "Piano dei pasti salvato su questo dispositivo.";
  }catch(error){
   console.error("Errore durante il salvataggio del piano dei pasti:", error);
   status.textContent = "Impossibile salvare il piano dei pasti. Riprova.";
  }finally{
   submit.disabled = false;
  }
 });

 render();
}

function renderNutritionPlanMeal(key, label, foods){
 const summary = foods?.length
  ? foods.slice(0, 2).map(food=>food.name).join(" · ")
  : "Non indicato nel piano";

 const heading = `
  <span class="nutritionMealPhoto nutritionMealPhoto--${key}" aria-hidden="true"></span>
  <span class="nutritionPlanMealTitle">
   <strong>${label}</strong>
   <span>${escapeEditValue(summary)}</span>
  </span>
 `;

 return `
  <section class="nutritionPlanMeal" data-plan-meal="${key}">
   ${foods?.length ? `
    <details class="nutritionPlanMealDetails" ${key === "colazione" ? "open" : ""}>
     <summary class="nutritionPlanMealHeader">${heading}<span class="nutritionMealChevron" aria-hidden="true">⌄</span></summary>
     <ul class="nutritionPlanMealList">${foods.map(food=>`
      <li>
       ${renderNutritionPlanFood(food)}
       ${food.alternatives?.length ? `
        <details class="nutritionPlanAlternatives">
         <summary>Alternative</summary>
         <ul>${food.alternatives.map(option=>`<li>${renderNutritionPlanFood(option)}</li>`).join("")}</ul>
        </details>
       ` : ""}
      </li>
     `).join("")}</ul>
    </details>
   ` : `<div class="nutritionPlanMealHeader nutritionPlanMealEmpty">${heading}</div>`}
  </section>
 `;
}

function renderNutritionPlanFood(food){
 return `<div class="nutritionPlanFood">
  <span>${escapeEditValue(food.name)}</span><strong>${escapeEditValue(food.quantity)}</strong>
 </div>`;
}
