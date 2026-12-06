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
  importLabel.textContent = plan ? "Cambia piano dei pasti" : "Importa piano dei pasti";

  if(!plan){
   section.innerHTML = "<p>Carica il file del piano per vedere i pasti giorno per giorno.</p>";
   return;
  }

  const day = plan.days[selectedPlanDay - 1] ?? plan.days[0];

  section.innerHTML = `
   <h3>${escapeEditValue(plan.title)}</h3>
   <div class="nutritionPlanDays" role="group" aria-label="Giorni del piano">
    ${plan.days.map(item=>`
     <button type="button" data-plan-day="${item.number}" aria-pressed="${item.number === day.number}">
      Giorno ${item.number}
     </button>
    `).join("")}
   </div>
   <h3>Giorno ${day.number}</h3>
   ${Object.entries(nutritionPlanMeals).map(([key, label])=>`
    <section class="nutritionPlanMeal" data-plan-meal="${key}">
     <h4>${label}</h4>
     ${day.meals[key]?.length ? `
      <ul>${day.meals[key].map(food=>`
       <li>
        ${renderNutritionPlanFood(food)}
        ${food.alternatives?.length ? `
         <details class="nutritionPlanAlternatives">
          <summary>Alternative per questa voce</summary>
          <ul>${food.alternatives.map(option=>`<li>${renderNutritionPlanFood(option)}</li>`).join("")}</ul>
         </details>
        ` : ""}
       </li>
      `).join("")}</ul>
     ` : "<p>Questo pasto non è indicato nel piano.</p>"}
    </section>
   `).join("")}
   ${plan.note ? `<p class="nutritionPlanNote">${escapeEditValue(plan.note)}</p>` : ""}
  `;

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

function renderNutritionPlanFood(food){
 return `<div class="nutritionPlanFood">
  <span>${escapeEditValue(food.name)}</span><strong>${escapeEditValue(food.quantity)}</strong>
 </div>`;
}
