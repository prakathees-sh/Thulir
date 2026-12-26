const apiRequest=async(path,options={})=>{try{const response=await fetch(path,{credentials:'include',headers:{'Content-Type':'application/json',...(options.headers||{})},...options});if(!response.ok)return null;return await response.json()}catch{return null}};
export const fetchMyRewards=()=>apiRequest('/api/rewards/me');
export const submitDisposalEstimate=(event)=>apiRequest('/api/rewards/estimates',{method:'POST',body:JSON.stringify({eventId:event.attemptId,category:event.wasteCategory})});
export const updateRewardSettings=(settings)=>apiRequest('/api/rewards/settings',{method:'PATCH',body:JSON.stringify(settings)});
export const fetchRewardLeaderboard=(period='all_time')=>apiRequest(`/api/rewards/leaderboard?period=${encodeURIComponent(period)}`);
