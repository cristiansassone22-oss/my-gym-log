function readNutritionPlanTools(title){
 try{
  const saved = JSON.parse(localStorage.getItem("nutritionPlanToolsV1"));
  if(saved?.title === title && saved.choices && Array.isArray(saved.checked)) return saved;
 }catch(error){
  console.error("Errore durante l’apertura delle preferenze della dieta:",error);
 }
 return {title,choices:{},checked:[]};
}

function saveNutritionPlanTools(state){
 try{
  localStorage.setItem("nutritionPlanToolsV1",JSON.stringify(state));
  return true;
 }catch(error){
  console.error("Errore durante il salvataggio delle preferenze della dieta:",error);
  toast("Salvataggio non riuscito. Riprova.");
  return false;
 }
}

function planChoiceKey(day, meal, index, food){
 return `${day.number}/${meal}/${index}/${food.name}`;
}

function getPlannedFoodChoice(state, day, meal, index, options){
 const saved = state.choices[planChoiceKey(day,meal,index,options[0])];
 return Math.max(0,options.findIndex(food=>food.name === saved));
}

function selectedPlanFoods(state,day,meal){
 return (day.meals[meal] ?? []).map((food,index)=>{
  const options = [food,...(food.alternatives ?? [])];
  const choice = getPlannedFoodChoice(state,day,meal,index,options);
  return {options,choice,food:options[choice]};
 });
}

function collectPlanShopping(days,state){
 const items = new Map();

 for(const day of days){
  for(const meal of Object.keys(day.meals)){
   for(const {food} of selectedPlanFoods(state,day,meal)){
    const key = normalizePlanFood(food.name) || food.name.trim().toLowerCase();
    if(!items.has(key)) items.set(key,{name:food.name,grams:0,portions:new Map()});
    const item = items.get(key);
    const grams = quantityInGrams(food.quantity);
    if(grams === ""){
     item.portions.set(food.quantity,(item.portions.get(food.quantity) ?? 0)+1);
    }else{
     item.grams += grams;
    }
   }
  }
 }

 return [...items].sort((a,b)=>a[1].name.localeCompare(b[1].name,"it"));
}

function openNutritionPlanTools(plan,tab){
 const content = document.getElementById("content");
 const state = readNutritionPlanTools(plan.title);
 let shoppingScope = "all";

 function render(){
  const day = plan.days[selectedPlanDay - 1] ?? plan.days[0];
  const showingShopping = tab === "shopping";
  content.innerHTML = `
   <section class="nutritionDietScreen">
    <button type="button" class="nutritionDietBack" id="nutritionToolsBack">‹ La mia dieta</button>
    <div class="nutritionPlanToolHeading">
     <h2>${showingShopping ? "Lista della spesa" : "Idee per cucinare"}</h2>
     <p>${showingShopping ? "Spunta quello che hai già o che hai comprato."
      : "Scegli una variante per vedere come preparare il pasto."}</p>
    </div>
    <div class="nutritionPlanToolTabs" role="group" aria-label="Strumenti della dieta">
     <button type="button" data-plan-tool="shopping" aria-pressed="${showingShopping}">Lista della spesa</button>
     <button type="button" data-plan-tool="recipes" aria-pressed="${!showingShopping}">Idee per cucinare</button>
    </div>
    ${showingShopping ? renderShopping(day) : renderRecipes(day)}
   </section>
  `;

  content.querySelector("#nutritionToolsBack").addEventListener("click",openNutritionDiet);
  content.querySelectorAll("[data-plan-tool]").forEach(button=>{
   button.addEventListener("click",()=>{
    if(tab === button.dataset.planTool) return;
    tab = button.dataset.planTool;
    render();
    window.scrollTo(0,0);
    content.querySelector(`[data-plan-tool="${tab}"]`).focus({preventScroll:true});
   });
  });

  content.querySelector("#planShoppingScope")?.addEventListener("change",event=>{
   shoppingScope = event.target.value;
   render();
   content.querySelector("#planShoppingScope").focus({preventScroll:true});
  });

  content.querySelectorAll("[data-shopping-item]").forEach(input=>{
   input.addEventListener("change",()=>{
    const checked = new Set(state.checked);
    if(input.checked) checked.add(input.dataset.shoppingItem);
    else checked.delete(input.dataset.shoppingItem);
    const updated = {...state,checked:[...checked]};
    if(saveNutritionPlanTools(updated)){
     state.checked = updated.checked;
     input.closest("li").classList.toggle("shoppingChecked",input.checked);
    }else{
     input.checked = !input.checked;
    }
   });
  });

  content.querySelector("#planRecipeDay")?.addEventListener("change",event=>{
   selectedPlanDay = Number(event.target.value);
   render();
   content.querySelector("#planRecipeDay").focus({preventScroll:true});
  });

  content.querySelectorAll("[data-recipe-choice]").forEach(select=>{
   select.addEventListener("change",()=>{
    const meal = select.dataset.meal;
    const index = Number(select.dataset.recipeChoice);
    const original = day.meals[meal][index];
    const options = [original,...original.alternatives];
    const key = planChoiceKey(day,meal,index,original);
    const choices = {...state.choices,[key]:options[Number(select.value)].name};
    if(saveNutritionPlanTools({...state,choices})){
     state.choices = choices;
     render();
     content.querySelector(`[data-meal="${meal}"][data-recipe-choice="${index}"]`).focus({preventScroll:true});
    }else{
     select.value = getPlannedFoodChoice(state,day,meal,index,options);
    }
   });
  });
 }

 function renderShopping(day){
  const days = shoppingScope === "all" ? plan.days : [day];
  const items = collectPlanShopping(days,state);

  return `
   <label class="nutritionToolField">Calcola la lista per
    <select id="planShoppingScope">
     <option value="all" ${shoppingScope === "all" ? "selected" : ""}>Tutto il piano</option>
     <option value="day" ${shoppingScope === "day" ? "selected" : ""}>Giorno ${day.number}</option>
    </select>
   </label>
   ${items.length ? `
    <ul class="nutritionShoppingList">${items.map(([key,item])=>{
     const done = state.checked.includes(key);
     const quantities = [...item.portions].map(([amount,count])=>count === 1 ? amount : `${count} × ${amount}`);
     if(item.grams) quantities.unshift(`${nutritionNumber.format(item.grams)} g`);
     return `<li class="${done ? "shoppingChecked" : ""}">
      <label>
       <input type="checkbox" data-shopping-item="${escapeEditValue(key)}" ${done ? "checked" : ""}>
       <span>${escapeEditValue(item.name)}</span><strong>${escapeEditValue(quantities.join(" + "))}</strong>
      </label>
     </li>`;
    }).join("")}</ul>
   ` : "<p>Per questa selezione non ci sono alimenti nel piano.</p>"}
  `;
 }

 function renderRecipes(day){
  return `
   <label class="nutritionToolField">Giorno del piano
    <select id="planRecipeDay">${plan.days.map(item=>`
     <option value="${item.number}" ${item.number === day.number ? "selected" : ""}>Giorno ${item.number}</option>
    `).join("")}</select>
   </label>
   ${Object.entries(nutritionPlanMeals).map(([meal,label])=>{
    const rows = selectedPlanFoods(state,day,meal);
    if(!rows.length) return "";

    const foods = rows.map(row=>row.food);
    return `
     <section class="nutritionPlanMeal nutritionRecipeCard">
      <div class="nutritionPlanMealHeader">
       <span class="nutritionMealPhoto nutritionMealPhoto--${meal}" aria-hidden="true"></span>
       <div class="nutritionRecipeTitle"><span>${label}</span><h3>${escapeEditValue(nutritionRecipeTitle(meal,foods))}</h3></div>
      </div>
      <div class="nutritionRecipeBody">
       <ul class="nutritionRecipeIngredients">${rows.map(({food,options,choice},index)=>`
        <li>${options.length > 1 ? `
         <label>Variante per ${escapeEditValue(options[0].name)}
          <select data-meal="${meal}" data-recipe-choice="${index}">
           ${options.map((option,i)=>`<option value="${i}" ${i === choice ? "selected" : ""}>
            ${escapeEditValue(option.name)} · ${escapeEditValue(option.quantity)}
           </option>`).join("")}
          </select>
         </label>
        ` : renderNutritionPlanFood(food)}</li>
       `).join("")}</ul>
       <ol class="nutritionRecipeSteps">${nutritionRecipeSteps(meal,foods).map(step=>`<li>${escapeEditValue(step)}</li>`).join("")}</ol>
      </div>
     </section>
    `;
   }).join("")}
  `;
 }

 render();
 window.scrollTo(0,0);
}

function nutritionRecipeTitle(meal,foods){
 const names = foods.map(food=>food.name.toLowerCase());
 if(meal === "colazione" && names.some(name=>name.includes("bevanda")) && names.some(name=>name.includes("fiocchi"))){
  return "Ciotola di cereali con bevanda vegetale";
 }
 if(meal === "merenda" && names.some(name=>name.includes("yogurt")) && foods.length === 2) return "Yogurt e frutta";
 const main = foods.filter(food=>!/^olio|^verdure a scelta/i.test(food.name)).slice(0,2);
 return (main.length ? main : foods).map((food,index)=>{
  const name = food.name.replace(/^\(C\)\s*/i,"").replace(" - ", " ");
  return index ? name.toLowerCase() : name;
 }).join(" con ");
}

function nutritionRecipeSteps(meal,foods){
 if(meal === "colazione"){
  if(foods.some(food=>/fiocchi/i.test(food.name)) && foods.some(food=>/bevanda/i.test(food.name))){
   return ["Versa i fiocchi scelti in una ciotola, aggiungi la bevanda nella quantità indicata e servi subito."];
  }
  return ["Pesa gli ingredienti indicati e disponili per la colazione."];
 }
 if(meal === "spuntino" || meal === "merenda"){
  if(foods.some(food=>/yogurt/i.test(food.name))){
   return ["Versa lo yogurt in una ciotola. Lava, taglia e aggiungi la frutta scelta, se prevista."];
  }
  return ["Lava la frutta scelta, puliscila e prepara la porzione indicata nel piano."];
 }

 const steps = [];
 for(const {name} of foods){
  if(/gnocchi|riso|miglio|amaranto|quinoa|grano saraceno/i.test(name)){
   steps.push(`Cuoci secondo le indicazioni della confezione: ${name}.`);
  }else if(/patate/i.test(name)){
   steps.push("Lava e taglia le patate, poi lessale o cuocile al forno finché sono tenere.");
  }else if(/verdure|bieta|lattuga|pomodor|zucca|melanzan|carot|rape/i.test(name)){
   steps.push(`Prepara le verdure previste: ${name}. Le varietà adatte alla cottura si possono fare al vapore.`);
  }else if(/uov/i.test(name)){
   steps.push("Prepara le uova sode oppure strapazzale in una padella antiaderente fino a cottura completa.");
  }else if(/polpo|seppie/i.test(name)){
   steps.push(`Lessa il pesce scelto fino a renderlo tenero: ${name}.`);
  }else if(/pesce|salmone|cernia|dentice|sogliola|orata|sgombro|spigola|tonno|palombo/i.test(name)){
   steps.push(`Cuoci il pesce al forno o al vapore: ${name}.`);
  }else if(/carne|manzo|tacchino|coniglio/i.test(name)){
   steps.push(`Cuoci la carne in padella o al forno secondo il taglio scelto: ${name}.`);
  }else if(/^olio/i.test(name)){
   steps.push("Condisci con la quantità di olio prevista nel piano.");
  }else{
   steps.push(`Aggiungi alla preparazione la quantità indicata di ${name.toLowerCase()}.`);
  }
 }
 return steps;
}
