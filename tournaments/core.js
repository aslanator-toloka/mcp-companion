(function(root){
  'use strict';
  const normalize = value => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-zа-яё0-9]/g,'');
  const scoring=Object.freeze({version:'signed-wld-5pct-v1',winBonus:.05,bonusCap:.5,fieldReference:16,placeInfluence:.25,priorWeight:1,minAppearances:4,scale:100});
  const playerMinAppearances=2;
  function performanceScore(r){
    const {wins:w,losses:l,draws:d=0,fieldSize:n,place:k,sharedPlaceCount:t=1}=r;
    if(r.provisional||![w,l,d,n,k,t].every(Number.isFinite)||![w,l,d,n,k,t].every(Number.isInteger)||w<0||l<0||d<0||w+l+d===0||n<1||k<1||t<1||k+t-1>n)return null;
    const base=w-l+Math.min(scoring.winBonus*w,scoring.bonusCap);
    const field=Math.sqrt(Math.log2(Math.max(2,n))/Math.log2(scoring.fieldReference));
    const midpoint=k+(t-1)/2;
    const position=n===1?0:(n+1-2*midpoint)/(n-1);
    const placeFactor=1+scoring.placeInfluence*Math.sign(base)*position;
    return {base,field,midpoint,position,placeFactor,points:scoring.scale*base*field*placeFactor};
  }
  function scoreData(data){
    const totals=new Map(data.characters.map(c=>[c.id,0]));
    const rosters=data.rosters.map(r=>{
      const parts=performanceScore(r),value=parts?.points??null;
      const pointsShare=value===null?null:value/r.variantCount;
      new Set(r.characterIds).forEach(id=>{if(totals.has(id)&&pointsShare!==null)totals.set(id,totals.get(id)+pointsShare);});
      return {...r,placementPoints:r.placementPoints??r.performancePoints,performancePoints:value,pointsShare,scoringComponents:parts};
    });
    return {...data,meta:{...data.meta,scoring:{...scoring}},characters:data.characters.map(c=>({...c,points:totals.get(c.id)})),rosters};
  }
  function createIndex(data){
    const characters = new Map(data.characters.map(c=>[c.id,c]));
    const byCharacter = new Map(data.characters.map(c=>[c.id,[]]));
    const byPlayer = new Map();
    const playerMetadata = new Map((data.players||[]).map(p=>[String(p.id),p]));
    data.rosters.forEach(r=>new Set(r.characterIds).forEach(id=>{if(byCharacter.has(id))byCharacter.get(id).push(r);}));
    data.rosters.forEach(r=>{if(r.playerId==null)return;const id=String(r.playerId);if(!byPlayer.has(id))byPlayer.set(id,[]);byPlayer.get(id).push(r);});
    return {characters,byCharacter,byPlayer,playerMetadata,rosters:data.rosters};
  }
  function affiliationRows(rows,affiliation=[]){
    const selected=new Set(Array.isArray(affiliation)?affiliation:(affiliation?[affiliation]:[]));
    return rows.filter(r=>!selected.size||r.affiliations.some(a=>selected.has(a))||(selected.has('__none__')&&!r.affiliations.length));
  }
  function scopeRows(rows,affiliation=[],playerId=null){
    return affiliationRows(rows,affiliation).filter(r=>playerId===null||String(r.playerId)===String(playerId));
  }
  function playerStats(index,playerId,affiliation=[]){
    const history=index.byPlayer.get(String(playerId));
    if(!history)return null;
    const rows=affiliationRows(history,affiliation),affiliations=new Map();
    rows.forEach(r=>new Set(r.affiliations).forEach(name=>{
      if(!affiliations.has(name))affiliations.set(name,new Set());
      affiliations.get(name).add(r.eventId+':'+r.playerId);
    }));
    const affiliationCounts=[...affiliations].map(([name,events])=>({name,appearances:events.size})).sort((a,b)=>b.appearances-a.appearances||a.name.localeCompare(b.name));
    const latest=history.reduce((a,b)=>b.date>a.date?b:a);
    const geo=index.playerMetadata.get(String(playerId));
    return {id:String(playerId),name:latest.player,aliases:[...new Set(history.map(r=>r.player))],
      countryCode:geo?.countryCode||null,country:geo?.country||null,
      affiliations:affiliationCounts.map(a=>a.name),affiliationCounts,primaryAffiliation:affiliationCounts[0]?.name||'',
      count:rows.length,resultsCount:new Set(rows.map(r=>r.eventId+':'+r.playerId)).size,events:new Set(rows.map(r=>r.eventId)).size,...scoreSummary(rows,playerMinAppearances)};
  }
  function playerList(index,query='',sort='points',affiliation='',country=''){
    const q=normalize(query),byName=(a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id);
    return [...index.byPlayer.keys()].map(id=>playerStats(index,id))
      .map(p=>{
        if(!affiliation)return p;
        const scoped=playerStats(index,p.id,[affiliation]);
        return scoped.count?{...p,count:scoped.count,resultsCount:scoped.resultsCount,events:scoped.events,points:scoped.points,average:scoped.average,weight:scoped.weight,scoredResults:scoped.scoredResults}:null;
      })
      .filter(p=>p&&(!country||(country==='__unknown__'?!p.countryCode:p.countryCode===country))&&(!q||normalize([p.id,...p.aliases,...p.affiliations,p.country||''].join(' ')).includes(q)))
      .sort((a,b)=>sort==='name'?byName(a,b):sort==='average'?(b.average-a.average||byName(a,b)):
        sort==='affiliation'?(Number(!a.primaryAffiliation)-Number(!b.primaryAffiliation)||a.primaryAffiliation.localeCompare(b.primaryAffiliation)||byName(a,b)):
        (b.points-a.points||byName(a,b)));
  }
  function scoreSummary(rows,minAppearances=scoring.minAppearances){
    let points=0,weight=0;
    const results=new Set();
    rows.forEach(r=>{
      if(r.provisional||!Number.isFinite(r.performancePoints)||!Number.isFinite(r.pointsShare))return;
      points+=r.pointsShare;
      weight+=1/(Number.isInteger(r.variantCount)&&r.variantCount>0?r.variantCount:1);
      results.add(r.eventId+':'+r.playerId);
    });
    return {points,average:results.size>=minAppearances&&weight?points/(weight+scoring.priorWeight):0,weight,scoredResults:results.size};
  }
  function scopedCharacters(data,index,affiliation=[],playerId=null){
    return data.characters.map(c=>{
      const rows=scopeRows(index.byCharacter.get(c.id)||[],affiliation,playerId);
      return {...c,count:rows.length,...scoreSummary(rows)};
    });
  }
  function affiliationList(index,sort='points'){
    const names=[...new Set(index.rosters.flatMap(r=>r.affiliations))];
    return names.map(name=>({name,...scoreSummary(affiliationRows(index.rosters,[name]))}))
      .sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):
        sort==='average'?((b.average??-Infinity)-(a.average??-Infinity)||a.name.localeCompare(b.name)):
        (b.points-a.points||a.name.localeCompare(b.name)));
  }
  const percentileProbs=[.25,.5,.75,.9,.95];
  // Player strength is shrunk towards zero, which is roughly a even record in
  // this scoring, by this many prior appearances. Three keeps a sustained
  // record above a single lucky result while scaling every player with ten or
  // more appearances by about the same factor, so it does not reorder them.
  const ratingPrior=3;
  function percentileAt(sorted,p){
    if(!sorted.length)return null;
    const i=(sorted.length-1)*p,low=Math.floor(i),high=Math.ceil(i);
    return low===high?sorted[low]:sorted[low]+(sorted[high]-sorted[low])*(i-low);
  }
  function percentileSummary(values,probs=percentileProbs){
    const sorted=values.filter(Number.isFinite).slice().sort((a,b)=>a-b);
    return Object.fromEntries(probs.map(p=>['p'+Math.round(p*100),percentileAt(sorted,p)]));
  }
  // One row per performance: roster variants of the same appearance repeat the
  // record, place and field, so counting them would multiply a single result.
  function performanceRows(rows){
    const seen=new Map();
    rows.forEach(r=>{const key=r.eventId+':'+r.playerId;if(!seen.has(key))seen.set(key,r);});
    return [...seen.values()];
  }
  function record(rows){
    return performanceRows(rows).reduce((a,r)=>({
      wins:a.wins+(r.wins||0),losses:a.losses+(r.losses||0),draws:a.draws+(r.draws||0)}),
      {wins:0,losses:0,draws:0});
  }
  // A player's strength is shrunk towards zero so a single lucky result cannot
  // top the table; see ratingPrior.
  function playerRatings(index,rows,prior=ratingPrior){
    const byPlayer=new Map();
    rows.forEach(r=>{const id=String(r.playerId);if(!byPlayer.has(id))byPlayer.set(id,[]);byPlayer.get(id).push(r);});
    return [...byPlayer].map(([id,own])=>{
      const summary=scoreSummary(own,0),geo=index.playerMetadata.get(id);
      const latest=own.reduce((a,b)=>b.date>a.date?b:a);
      return {id,name:latest.player,countryCode:geo?.countryCode||null,country:geo?.country||null,
        rosters:own.length,results:summary.scoredResults,appearances:performanceRows(own).length,
        points:summary.points,weight:summary.weight,
        rating:summary.weight?summary.points/(summary.weight+prior):0,
        raw:summary.weight?summary.points/summary.weight:0,
        ...record(own)};
    }).sort((a,b)=>b.rating-a.rating||b.points-a.points||a.name.localeCompare(b.name));
  }
  // A roster tagged with several affiliations plays individual games under one
  // of them, and the games panel records which. Only games played as this
  // affiliation are counted, so a shared roster does not lend its other
  // faction's games to this one.
  function leadershipRows(rows,usage,faction=null){
    if(!usage)return [];
    const totals=new Map();
    performanceRows(rows).forEach(r=>{
      (usage.get(r.eventId+':'+r.playerId)||[]).forEach(use=>{
        if(faction!==null&&use.faction!==faction)return;
        const key=(use.leadership||'')+'|'+(use.faction||'');
        if(!totals.has(key))totals.set(key,{leadership:use.leadership,faction:use.faction,
          games:0,wins:0,losses:0,draws:0,vpFor:0,vpAgainst:0,players:new Set(),events:new Set()});
        const row=totals.get(key);
        row.games+=use.games;row.wins+=use.wins;row.losses+=use.losses;row.draws+=use.draws;
        row.vpFor+=use.vpFor||0;row.vpAgainst+=use.vpAgainst||0;
        row.players.add(String(r.playerId));row.events.add(r.eventId);
      });
    });
    return [...totals.values()].map(row=>({...row,players:row.players.size,events:row.events.size,
      winRate:row.games?row.wins/row.games*100:0,
      vpMargin:row.games?(row.vpFor-row.vpAgainst)/row.games:0}))
      .sort((a,b)=>b.games-a.games||String(a.leadership||'').localeCompare(String(b.leadership||'')));
  }
  function affiliationProfile(data,index,name,options={}){
    const {topPlayers=10,minPercentile=null,leadershipUsage=null,leadership='',prior=ratingPrior}=options;
    let rows=affiliationRows(index.rosters,[name]);
    const allRatings=playerRatings(index,rows,prior);
    let threshold=null,cohort=null;
    if(minPercentile!==null&&allRatings.length){
      threshold=percentileAt(allRatings.map(p=>p.rating).slice().sort((a,b)=>a-b),minPercentile);
      cohort=new Set(allRatings.filter(p=>p.rating>=threshold).map(p=>p.id));
      rows=rows.filter(r=>cohort.has(String(r.playerId)));
    }
    if(leadership&&leadershipUsage)
      rows=rows.filter(r=>(leadershipUsage.get(r.eventId+':'+r.playerId)||[])
        .some(use=>(use.leadership||'')===leadership&&use.faction===name));
    const ratings=minPercentile===null&&!leadership?allRatings:playerRatings(index,rows,prior);
    const results=performanceRows(rows),totals=record(rows);
    const games=totals.wins+totals.losses+totals.draws;
    return {name,rosters:rows.length,results:results.length,
      players:new Set(rows.map(r=>String(r.playerId))).size,
      events:new Set(rows.map(r=>r.eventId)).size,
      ...totals,games,winRate:games?totals.wins/games*100:0,
      ...scoreSummary(rows),
      playerPercentiles:percentileSummary(allRatings.map(p=>p.rating)),
      cohortThreshold:threshold,cohortPlayers:cohort?cohort.size:allRatings.length,
      topPlayers:ratings.slice(0,topPlayers).map(p=>({...p,
        rosters:rows.filter(r=>String(r.playerId)===p.id)
          .slice().sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id))})),
      leaderships:leadershipRows(rows,leadershipUsage,name)};
  }
  function affiliationTable(data,index,options={}){
    const {sort='points',minPercentile=null,leadershipUsage=null}=options;
    const names=[...new Set(index.rosters.flatMap(r=>r.affiliations))];
    const total=performanceRows(index.rosters).length;
    return names.map(name=>{
      const profile=affiliationProfile(data,index,name,{...options,topPlayers:0,leadershipUsage});
      return {...profile,share:total?profile.results/total*100:0};
    }).sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):
      sort==='results'?(b.results-a.results||a.name.localeCompare(b.name)):
      sort==='winRate'?(b.winRate-a.winRate||a.name.localeCompare(b.name)):
      sort==='average'?((b.average??-Infinity)-(a.average??-Infinity)||a.name.localeCompare(b.name)):
      sort==='p90'?((b.playerPercentiles.p90??-Infinity)-(a.playerPercentiles.p90??-Infinity)||a.name.localeCompare(b.name)):
      (b.points-a.points||a.name.localeCompare(b.name)));
  }
  function characterList(data,query='',onlyUsed=false,sort='points'){
    const q=normalize(query);
    return data.characters.filter(c=>(!onlyUsed||c.count>0)&&(!q||normalize(c.name+' '+c.alterEgo+' '+c.id).includes(q)))
      .sort((a,b)=>sort==='average'?((b.average??-Infinity)-(a.average??-Infinity)||a.name.localeCompare(b.name)):
        sort==='points'?((b.points||0)-(a.points||0)||a.name.localeCompare(b.name)):
        sort==='frequency'?(b.count-a.count||a.name.localeCompare(b.name)):(a.name.localeCompare(b.name)||String(a.alterEgo||'').localeCompare(String(b.alterEgo||''))));
  }
  function rosterList(index,id,query='',sort='recent',affiliation='',playerId=null){
    const q=normalize(query);
    const selectedAffiliations=new Set(Array.isArray(affiliation)?affiliation:(affiliation?[affiliation]:[]));
    return (id===null?index.rosters:(index.byCharacter.get(id)||[])).filter(r=>(playerId===null||String(r.playerId)===String(playerId))&&(!selectedAffiliations.size||r.affiliations.some(a=>selectedAffiliations.has(a)))&&(!q||normalize([r.player,r.event,r.location,...r.affiliations].join(' ')).includes(q)))
      .slice().sort((a,b)=>sort==='wins'?(b.wins-a.wins||a.losses-b.losses||b.date.localeCompare(a.date)||a.id.localeCompare(b.id)):
        sort==='player'?(a.player.localeCompare(b.player)||b.date.localeCompare(a.date)||a.id.localeCompare(b.id)):
        (b.date.localeCompare(a.date)||b.wins-a.wins||a.losses-b.losses||a.id.localeCompare(b.id)));
  }
  function statistics(index,id,total,affiliation=[],playerId=null){
    const rows=scopeRows(index.byCharacter.get(id)||[],affiliation,playerId);
    const peers=new Map();
    rows.forEach(r=>new Set(r.characterIds).forEach(other=>{if(other!==id)peers.set(other,(peers.get(other)||0)+1);}));
    return {count:rows.length,events:new Set(rows.map(r=>r.eventId)).size,players:new Set(rows.map(r=>r.playerId)).size,
      share:total?rows.length/total*100:0,...scoreSummary(rows),
      peers:[...peers].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,4)};
  }
  const api={normalize,createIndex,characterList,ratingPrior,percentileProbs,percentileAt,percentileSummary,performanceRows,record,playerRatings,leadershipRows,affiliationProfile,affiliationTable,rosterList,statistics,affiliationRows,scopeRows,scoreSummary,scopedCharacters,affiliationList,playerStats,playerList,playerMinAppearances,scoring,performanceScore,scoreData};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AtlasCore=api;
})(typeof window==='undefined'?globalThis:window);
