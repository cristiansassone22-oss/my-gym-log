let progressPeriod = 7;
let progressEndDate;
let progressSelectedDate;
const progressFormat = new Intl.NumberFormat("it-IT", {maximumFractionDigits:2, useGrouping:"always"});

function progressMoveDate(day, offset){
 const date = new Date(`${day}T12:00:00`);
 date.setDate(date.getDate() + offset);
 return nutritionDateKey(date);
}

function progressNumber(value){
 if((typeof value !== "number" && typeof value !== "string") || String(value).trim() === "") return null;
 const number = Number(String(value).replace(",","."));
 return Number.isFinite(number) && number >= 0 ? number : null;
}

function progressSessionMetrics(session){
 const stats = {sets:0,volume:null};
 const exercises = (Array.isArray(session.exercises) ? session.exercises : []).flatMap(exercise=>{
  if(!exercise) return [];
  const sets = (Array.isArray(exercise.sets) ? exercise.sets : []).flatMap((set,index)=>{
   const kg = progressNumber(set?.kg);
   const reps = progressNumber(set?.reps);
   if(kg === null && reps === null && set?.completed !== true) return [];

   stats.sets++;
   if(kg !== null && reps !== null) stats.volume = (stats.volume ?? 0) + kg * reps;
   return [{number:index + 1,kg,reps,completed:set?.completed === true}];
  });
  return sets.length ? [{name:exercise.name,sets}] : [];
 });
 return {...stats,exercises,day:session.day,duration:progressNumber(session.duration)};
}

function progressDayData(days, history, nutritionLog){
 const records = new Map(days.map(date=>[date,{date,sessions:[],entries:[],totals:{}}]));

 for(const session of history){
  if(!session) continue;
  const day = records.get(nutritionEntryDay({date:session.date}));
  if(day) day.sessions.push(progressSessionMetrics(session));
 }

 for(const {entry,meal} of planLogRecords(nutritionLog)){
  if(!entry) continue;
  const day = records.get(nutritionEntryDay(entry));
  if(!day) continue;

  day.entries.push({...entry,meal});
  const values = {kcal:entry.kcal ?? entry.calories,protein:entry.protein,carbs:entry.carbs,fat:entry.fat ?? entry.fats};
  for(const [key,value] of Object.entries(values)){
   const number = progressNumber(value);
   if(number !== null) day.totals[key] = (day.totals[key] ?? 0) + number;
  }
 }

 return [...records.values()];
}

function progressAverage(days,key){
 const withValue = days.filter(day=>day.totals[key] !== undefined);
 const count = withValue.length;
 const average = count ? withValue.reduce((sum,day)=>sum + day.totals[key],0) / count : null;
 return {average,count};
}

function progressVolume(sessions){
 const known = sessions.map(session=>session.volume).filter(volume=>volume !== null);
 return known.length ? known.reduce((sum,volume)=>sum + volume,0) : null;
}

function progressValue(value,unit){
 return value == null ? "—" : `${progressFormat.format(value)} ${unit}`;
}

function progressWorkoutLabel(count){
 return `${count} ${count === 1 ? "allenamento" : "allenamenti"}`;
}

function openProgressDashboard(){
 const content = document.getElementById("content");
 const today = nutritionDateKey();
 progressEndDate ||= today;
 progressSelectedDate ||= progressEndDate;

 document.querySelectorAll(".tabs button.active").forEach(button=>button.classList.remove("active"));
 document.querySelector(".save").style.display = "none";
 setMobileNav("mobileProgress");

 function render(chartScroll){
  const periodDates = Array.from({length:progressPeriod},(_,index)=>
   progressMoveDate(progressEndDate,index - progressPeriod + 1));
  const history = JSON.parse(localStorage.getItem("gymHistory") || "[]");
  const days = progressDayData(periodDates,history,readNutritionLog());
  const selected = days.find(day=>day.date === progressSelectedDate) ?? days.at(-1);
  progressSelectedDate = selected.date;
  const sessions = days.flatMap(day=>day.sessions);
  const nutritionDays = days.filter(day=>day.entries.length).length;
  const kcal = progressAverage(days,"kcal");

  content.innerHTML = `
   <section class="progressDashboard" aria-labelledby="progressTitle">
    <div class="progressHero">
     <h2 id="progressTitle">Progressi</h2>
     <p>Allenamento e alimentazione · ${window.gymNative ? "App iPhone" : "Versione web"}</p>
    </div>

    <div class="progressPeriods" role="group" aria-label="Periodo">
     ${[[1,"Giorno"],[7,"7 giorni"],[30,"30 giorni"]].map(([value,label])=>`
      <button type="button" data-progress-period="${value}" aria-pressed="${progressPeriod === value}">${label}</button>
     `).join("")}
    </div>
    <div class="nutritionDayControls progressDateControls">
     <button type="button" data-progress-offset="-1" aria-label="Giorno precedente">‹</button>
     <input id="progressEndDate" type="date" aria-label="${progressPeriod === 1 ? "Data" : "Ultimo giorno del periodo"}"
      value="${progressEndDate}" max="${today}">
     <button type="button" data-progress-offset="1" aria-label="Giorno successivo" ${progressEndDate === today ? "disabled" : ""}>›</button>
     <button type="button" id="progressToday" ${progressEndDate === today ? "disabled" : ""}>Oggi</button>
    </div>
    ${window.gymNative ? '<section class="progressCard" id="progressWatchRegion" aria-live="polite"></section>' : ""}


    ${progressPeriod > 1 ? `
     <p class="progressRange">${nutritionDateLabel(days[0].date)} – ${nutritionDateLabel(progressEndDate)}</p>
     <div class="progressSummary">
      <section>
       <h3>Allenamento</h3>
       <strong>${progressWorkoutLabel(sessions.length)}</strong>
       <p>${sessions.reduce((sum,session)=>sum + session.sets,0)} serie con dati</p>
       <p>Volume registrato ${progressValue(progressVolume(sessions),"kg")}</p>
      </section>
      <section>
       <h3>Alimentazione</h3>
       <strong>${progressValue(kcal.average,"kcal")}</strong>
       <p>Media su ${kcal.count} giorni con calorie</p>
       <p>Diario compilato ${nutritionDays}/${progressPeriod} giorni</p>
      </section>
     </div>
     ${renderProgressTimeline(days,selected.date)}
     <section class="progressCard">
      <h3>Macronutrienti medi</h3>
      ${renderProgressNutrition(days)}
     </section>
    ` : ""}

    ${renderProgressDay(selected)}
    ${window.gymNative ? "" : `<section class="progressWatchWeb">
     <h3>Apple Watch</h3>
     <p class="progressSubtle">Per collegare Salute, apri Progressi nell’app My Gym Log installata dal Mac.</p>
    </section>`}
    <button class="progressLink" type="button" id="progressExerciseStats">Statistiche per esercizio ›</button>
   </section>
  `;

  const watchRegion = content.querySelector("#progressWatchRegion");
  if(watchRegion) updateProgressWatch(watchRegion,periodDates[0],progressEndDate,selected.date);
  const chart = content.querySelector(".progressTimeline");
  if(chart) chart.scrollLeft = chartScroll ?? chart.scrollWidth;

  function changeDate(date){
   progressEndDate = progressSelectedDate = date;
   render();
  }

  content.querySelectorAll("[data-progress-period]").forEach(button=>button.addEventListener("click",()=>{
   progressPeriod = Number(button.dataset.progressPeriod);
   if(progressPeriod === 1) progressEndDate = progressSelectedDate;
   render();
   content.querySelector(`[data-progress-period="${progressPeriod}"]`).focus({preventScroll:true});
  }));
  content.querySelector("#progressEndDate").addEventListener("change",event=>{
   if(event.target.value && event.target.validity.valid) changeDate(event.target.value);
  });
  content.querySelectorAll("[data-progress-offset]").forEach(button=>button.addEventListener("click",()=>{
   changeDate(progressMoveDate(progressEndDate,Number(button.dataset.progressOffset)));
  }));
  content.querySelector("#progressToday").addEventListener("click",()=>changeDate(today));
  content.querySelectorAll("[data-progress-day]").forEach(button=>button.addEventListener("click",()=>{
   progressSelectedDate = button.dataset.progressDay;
   render(chart.scrollLeft);
   content.querySelector(`[data-progress-day="${progressSelectedDate}"]`).focus({preventScroll:true});
  }));
  content.querySelector("#progressOpenDiary").addEventListener("click",()=>openNutrition(selected.date));
  content.querySelector("#progressExerciseStats").addEventListener("click",()=>{
   showProgress();
   const back = document.createElement("button");
   back.className = "progressLegacyBack";
   back.type = "button";
   back.textContent = "‹ Panoramica progressi";
   back.addEventListener("click",openProgressDashboard);
   content.prepend(back);
   window.scrollTo(0,0);
  });
 }

 render();
 window.scrollTo(0,0);
}

function renderProgressNutrition(days){
 const targets = readNutritionTargets();
 return `<ul class="progressNutrition">${Object.entries(nutritionMetrics).filter(([key])=>key !== "kcal" || days.length === 1).map(([key,{label,unit}])=>{
  const {average,count} = progressAverage(days,key);
  const target = progressNumber(targets[key]);
  const hasTarget = target > 0 && average !== null;
  const value = progressValue(average,unit);
  return `<li>
   <div><span>${label}</span><strong>${value}${hasTarget ? ` / ${progressValue(target,unit)}` : ""}</strong></div>
   ${hasTarget ? `<progress value="${Math.min(average,target)}" max="${target}" aria-label="${label} rispetto all’obiettivo"></progress>` : ""}
   ${days.length > 1 ? `<small>${count} ${count === 1 ? "giorno" : "giorni"} con dati</small>` : ""}
  </li>`;
 }).join("")}</ul>`;
}

function renderProgressTimeline(days,selected){
 const max = Math.max(100,Math.ceil(Math.max(...days.map(day=>day.totals.kcal ?? 0))/100)*100);
 return `
  <section class="progressCard">
   <h3>Allenamenti e calorie per giorno</h3>
   <p class="progressSubtle">Barre: calorie registrate, scala 0–${progressValue(max,"kcal")}. «All.» indica gli allenamenti.${days.length > 7 ? " Scorri per vedere gli altri giorni." : ""}</p>
   <div class="progressTimeline" style="--progress-days:${days.length}" role="group" aria-label="Seleziona un giorno del periodo">
    ${days.map(day=>{
     const dayLabel = day.date.slice(8,10) + "/" + day.date.slice(5,7);
     const amount = day.totals.kcal;
     const height = amount === undefined ? 0 : (100 * amount / max);
     const description = amount === undefined ? "Calorie non registrate" : progressValue(amount,"kcal");
     return `<button type="button" data-progress-day="${day.date}" aria-pressed="${day.date === selected}"
      aria-label="${nutritionDateLabel(day.date)}, ${description}, ${progressWorkoutLabel(day.sessions.length)}">
      <span class="progressBarTrack" aria-hidden="true">${amount === undefined ? "—" : amount === 0 ? "0"
       : `<span class="progressBar" style="height:${height}%"></span>`}</span>
      <span>${dayLabel}</span>
      <small>${day.sessions.length ? `${day.sessions.length} all.` : "·"}</small>
     </button>`;
    }).join("")}
   </div>
  </section>`;
}

function renderProgressDay(day){
 const sessions = day.sessions;
 return `
  <section class="progressCard" aria-labelledby="progressDayTitle">
   <h3 id="progressDayTitle">${new Date(`${day.date}T12:00:00`).toLocaleDateString("it-IT",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</h3>
   <div class="progressDailyGrid">
    <div>
     <h4>Allenamento</h4>
     ${sessions.length ? `
      <p>${progressWorkoutLabel(sessions.length)} · ${sessions.reduce((sum,session)=>sum + session.sets,0)} serie con dati</p>
      <p>Volume registrato ${progressValue(progressVolume(sessions),"kg")}</p>
      ${sessions.map(session=>`
       <details class="progressSession">
        <summary>${session.day ? "Giorno " + escapeEditValue(session.day) : "Allenamento"}
         ${session.duration ? ` · ${progressValue(session.duration,"min")}` : ""}</summary>
        ${session.exercises.length ? `
         <ul>${session.exercises.map(exercise=>`<li><strong>${escapeEditValue(exercise.name)}</strong>
          <span>${exercise.sets.map(set=>{
           const values = [set.kg === null ? "" : progressValue(set.kg,"kg"),set.reps === null ? "" : progressValue(set.reps,"rip.")].filter(Boolean);
           return `S${set.number} ${values.length ? values.join(" × ") : "completata"}`;
          }).join(" · ")}</span></li>`).join("")}</ul>
        ` : "<p>Carichi e ripetizioni non registrati.</p>"}
       </details>`).join("")}
     ` : '<p class="progressSubtle">Nessun allenamento registrato.</p>'}
    </div>
    <div>
     <h4>Alimentazione</h4>
     ${day.entries.length ? renderProgressNutrition([day])
      : '<p class="progressSubtle">Nessun alimento registrato.</p>'}
     ${day.entries.length ? renderProgressMeals(day.entries) : ""}
     <button type="button" class="progressLink" id="progressOpenDiary">Apri diario ›</button>
    </div>
   </div>
  </section>`;
}

function renderProgressMeals(entries){
 const groups = Object.entries(nutritionMeals).map(([key,label])=>[label,entries.filter(entry=>entry.meal === key)]);
 groups.push(["Altri alimenti",entries.filter(entry=>!Object.hasOwn(nutritionMeals,entry.meal))]);

 return `<details class="progressSession">
  <summary>Pasti registrati</summary>
  ${groups.filter(([,foods])=>foods.length).map(([label,foods])=>`
   <h4>${label}</h4>
   ${renderNutritionEntries(foods)}
  `).join("")}
 </details>`;
}
