const completeBackupKeys = new Set([
 "gymHistory","gymFavorites","bodyWeight","manualHistoryImportedV1",
 "draftWorkout","workoutDraftDay","completedSets",
 "nutritionLog","nutritionTargets","nutritionCustomFoods","nutritionMealPlanV1","nutritionPlanToolsV1"
]);

function isGymBackupKey(key){
 return completeBackupKeys.has(key) || key.startsWith("gymNote::");
}

function encodeGymDocument(documentEntry){
 return new Promise((resolve,reject)=>{
  const reader = new FileReader();
  reader.onerror = ()=>reject(reader.error);
  reader.onload = ()=>resolve({
   name:documentEntry.name,
   type:documentEntry.file.type,
   encoded:reader.result.slice(reader.result.indexOf(",")+1)
  });
  reader.readAsDataURL(documentEntry.file);
 });
}

async function makeCompleteGymBackup(){
 const values = {};
 Object.keys(localStorage).filter(isGymBackupKey).forEach(key=>{
  values[key] = localStorage.getItem(key);
 });
 const documents = await withDietDocuments("readonly",store=>store.getAll());
 return {
  format:"my-gym-log-full-backup",version:2,
  values,documents:await Promise.all(documents.map(encodeGymDocument))
 };
}

async function exportCompleteGymBackup(){
 try{
  const json = JSON.stringify(await makeCompleteGymBackup());
  if(window.gymNative){
   await window.gymNative.exportFile(json);
  }else{
   const url = URL.createObjectURL(new Blob([json],{type:"application/json"}));
   const download = document.createElement("a");
   download.href = url;
   download.download = "MY-GYM-LOG-backup-completo.json";
   document.body.appendChild(download);
   download.click();
   download.remove();
   setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  toast("Copia completa pronta ✓");
 }catch(error){
  console.error("Errore nella creazione del backup completo:",error);
  toast("Impossibile creare la copia completa");
 }
}

function validateCompleteGymBackup(backup){
 if(backup?.format !== "my-gym-log-full-backup" || backup.version !== 2 ||
  !backup.values || typeof backup.values !== "object" || Array.isArray(backup.values) ||
  !Array.isArray(backup.documents)){
  throw new Error("Il file non è una copia completa di MY GYM LOG.");
 }

 for(const [key,value] of Object.entries(backup.values)){
  if(!isGymBackupKey(key) || typeof value !== "string"){
   throw new Error("La copia contiene dati non validi.");
  }
  if(key.startsWith("gymNote::") || ["workoutDraftDay","manualHistoryImportedV1"].includes(key)) continue;
  const parsed = JSON.parse(value);
  if(!parsed || typeof parsed !== "object" ||
   (["gymHistory","gymFavorites","bodyWeight","nutritionCustomFoods"].includes(key) && !Array.isArray(parsed)) ||
   (key === "nutritionMealPlanV1" && !validateNutritionPlan(parsed))){
   throw new Error("La copia contiene dati non validi.");
  }
 }

 return backup.documents.map(documentEntry=>{
  const {name,type,encoded} = documentEntry ?? {};
  if(typeof name !== "string" || !name.trim() || !Object.values(dietFileTypes).includes(type) ||
   typeof encoded !== "string"){
   throw new Error("La copia contiene documenti non validi.");
  }
  const bytes = Uint8Array.from(atob(encoded),character=>character.charCodeAt(0));
  return {name,type,encoded,file:new Blob([bytes],{type})};
 });
}

async function restoreCompleteGymBackup(backup, confirmReplacement = window.confirm){
 const incomingDocuments = validateCompleteGymBackup(backup);
 const previousValues = Object.fromEntries(Object.keys(backup.values).map(key=>[key,localStorage.getItem(key)]));
 // The app initializes the selected workout tab on first launch even before data is recorded.
 const conflicts = Object.keys(previousValues).filter(key=>key !== "workoutDraftDay" &&
  previousValues[key] !== null && previousValues[key] !== backup.values[key]);
 if(conflicts.length && !confirmReplacement(
  "Questa copia sostituirà alcuni dati già presenti in questa app. Continua solo se vuoi ripristinare quelli della copia."
 )){
  return false;
 }

 const existingDocuments = await withDietDocuments("readonly",store=>store.getAll());
 const fingerprints = new Set((await Promise.all(existingDocuments.map(encodeGymDocument))).map(gymDocumentFingerprint));
 const additions = incomingDocuments.filter(entry=>{
  const key = gymDocumentFingerprint(entry);
  if(fingerprints.has(key)) return false;
  fingerprints.add(key);
  return true;
 });

 const modified = [];
 try{
  for(const [key,value] of Object.entries(backup.values)){
   localStorage.setItem(key,value);
   modified.push(key);
  }
  if(additions.length){
   await withDietDocuments("readwrite",store=>additions.forEach(({name,file})=>store.add({name,file})));
  }
 }catch(error){
  for(const key of modified.reverse()){
   if(previousValues[key] === null) localStorage.removeItem(key);
   else localStorage.setItem(key,previousValues[key]);
  }
  throw error;
 }
 return true;
}

function gymDocumentFingerprint({name,type,encoded}){
 return JSON.stringify([name,type,encoded]);
}

async function importCompleteGymBackup(input){
 const file = input.files[0];
 if(!file) return;
 try{
  const backup = JSON.parse(await file.text());
  if(await restoreCompleteGymBackup(backup)){
   toast("Copia completa importata ✓");
   setTimeout(()=>location.reload(),600);
  }
 }catch(error){
  console.error("Errore durante l’importazione della copia completa:",error);
  toast("Impossibile importare il file. Controlla che sia una copia completa.");
 }finally{
  input.value = "";
 }
}
