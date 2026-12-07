function renderGymHistory(content, history) {
 let filter = "";
 const calendar = new Intl.DateTimeFormat("it-IT", {month:"long",year:"numeric"});
 const dateLabel = new Intl.DateTimeFormat("it-IT", {dateStyle:"medium",timeStyle:"short"});

 function renderHistory() {
  let month = null;
  const sessions = history.filter(session=> !filter || session.day === filter);
  const items = sessions.map(session=>{
   const date = new Date(session.date);
   const validDate = !Number.isNaN(date.getTime());
   const group = validDate ? calendar.format(date) : "Senza data";
   const dateText = validDate ? dateLabel.format(date) : "Data non disponibile";
   let heading = "";
   if(group !== month) {
    month = group;
    heading = `<h3 class="historyMonth">${group}</h3>`;
   }
   const exercises = (Array.isArray(session.exercises) ? session.exercises : []).flatMap(exercise=>{
    const sets = (Array.isArray(exercise.sets) ? exercise.sets : []).filter(set=>set?.kg || set?.reps);
    return sets.length ? [{name:exercise.name,sets}] : [];
   });
   const series = exercises.reduce((count,exercise)=>count + exercise.sets.length,0);
   const duration = Number(session.duration);
   return `${heading}<details class="historySession">
    <summary><div><strong>Giorno ${escapeEditValue(String(session.day ?? "—"))}</strong>
     <time>${dateText}${duration > 0 ? ` · ${duration} min` : ""}</time>
     <span>${series} ${series === 1 ? "serie registrata" : "serie registrate"}</span></div></summary>
    <ul>${exercises.map(exercise=>`<li><strong>${escapeEditValue(exercise.name)}</strong>
     <span>${exercise.sets.map(set=>`${escapeEditValue(String(set.kg || "—"))} kg × ${escapeEditValue(String(set.reps || "—"))}`).join(" · ")}</span></li>`).join("")}</ul>
   </details>`;
  }).join("");
  content.innerHTML = `
   <div class="titleBox"><h2>Storico</h2><p>Allenamenti salvati</p></div>
   <div class="historyFilters" role="group" aria-label="Filtra gli allenamenti">
    ${["","A","B","C"].map(day=>`<button type="button" data-history-day="${day}" aria-pressed="${day === filter}">${day ? `Giorno ${day}` : "Tutti"}</button>`).join("")}
   </div>
   ${items || '<p>Nessun allenamento registrato per questa selezione.</p>'}
  `;
  content.querySelectorAll("[data-history-day]").forEach(button=>button.addEventListener("click",()=>{
   filter = button.dataset.historyDay;
   renderHistory();
   content.querySelector(`[data-history-day="${filter}"]`).focus({preventScroll:true});
  }));
 }

 renderHistory();
 window.scrollTo(0,0);
}
