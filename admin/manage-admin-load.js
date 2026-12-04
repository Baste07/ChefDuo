// Start these independent reads together and settle each section separately so
// a slow audit log cannot hold the administrator roster on a loading state.
export function loadAdminPageData({loadRoster,loadActivity,onRoster=()=>{},onActivity=()=>{},onRosterError=()=>{},onActivityError=()=>{}}){
  const settle=(load,onValue,onError)=>Promise.resolve().then(load).then(value=>{
    onValue(value);
    return {status:'fulfilled',value};
  },error=>{
    onError(error);
    return {status:'rejected',reason:error};
  });
  const reads=[];
  if(loadRoster)reads.push(settle(loadRoster,onRoster,onRosterError));
  if(loadActivity)reads.push(settle(loadActivity,onActivity,onActivityError));
  return Promise.all(reads);
}
