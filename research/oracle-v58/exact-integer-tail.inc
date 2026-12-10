// Included by the v47 native reference only in the opt-in integer build.
// The v47 state quotient and reward shaping are shared; all probability
// arithmetic, scaling and maximization below are exact.
#ifdef ORACLE_REPORT_PEAK_RSS
#include <sys/resource.h>
#endif
namespace integer_tail {
constexpr unsigned D=7776;
#if defined(ORACLE_FIFTEEN_INTEGER)
constexpr int MAX_TURNS=15;
constexpr int LIMBS=10;
#elif defined(ORACLE_FOURTEEN_INTEGER)
constexpr int MAX_TURNS=14;
constexpr int LIMBS=9;
#elif defined(ORACLE_THIRTEEN_INTEGER)
constexpr int MAX_TURNS=13;
constexpr int LIMBS=9;
#elif defined(ORACLE_TWELVE_INTEGER)
constexpr int MAX_TURNS=12;
constexpr int LIMBS=8;
#elif defined(ORACLE_ELEVEN_INTEGER)
constexpr int MAX_TURNS=11;
constexpr int LIMBS=7;
#elif defined(ORACLE_EXTENDED_INTEGER)
constexpr int MAX_TURNS=10;
constexpr int LIMBS=7;
#else
constexpr int MAX_TURNS=7;
constexpr int LIMBS=5;
#endif
// D < 2^13 and the shifted physical Big Points reward is < 2^6.
static_assert(64*LIMBS >= 13*3*MAX_TURNS+6);
#ifdef ORACLE_DEPTH_LIMBS
// A subtree with n turns never needs more than 3*n chances, each
// with mass D. The fixed arrays and memo representation are unchanged.
int activeLimbs=LIMBS;
struct LimbScope {
 const int saved=activeLimbs;
 explicit LimbScope(int turns){activeLimbs=(13*3*turns+6+63)/64;}
 ~LimbScope(){activeLimbs=saved;}
 LimbScope(LimbScope const&)=delete;
 LimbScope& operator=(LimbScope const&)=delete;
};
#else
constexpr int activeLimbs=LIMBS;
#endif
struct Wide {
 array<uint64_t,LIMBS> w{};
 explicit Wide(uint64_t u=0){w[0]=u;}
 bool operator<(Wide const& rhs) const{
  for(int i=activeLimbs-1;i>=0;i--)if(w[i]!=rhs.w[i])return w[i]<rhs.w[i];
  return false;
 }
 bool operator==(Wide const& rhs) const{return w==rhs.w;}
 void addScaled(Wide const& x,unsigned m){
#if defined(ORACLE_DEPTH_LIMBS) && defined(ORACLE_CHECK_DEPTH_LIMBS)
  for(int i=activeLimbs;i<LIMBS;i++)if(w[i]||x.w[i])
   throw logic_error("nonzero high limb in narrowed Bellman operation");
#endif
  unsigned __int128 carry=0;
  for(int i=0;i<activeLimbs;i++){
   carry+=static_cast<unsigned __int128>(x.w[i])*m+w[i];
   w[i]=static_cast<uint64_t>(carry);carry>>=64;
  }
  if(carry)throw overflow_error("integer Bellman coefficient overflow");
 }
#ifdef ORACLE_BATCH_UNIT_HOLDS
 // Six equally likely next faces. Add a complete column of limbs
 // before propagating its carry, rather than traversing six times.
 template<size_t N>
 void sumSix(array<Wide,N> const& src,array<int,6> const& kids){
  auto const& a=src[kids[0]].w;auto const& b=src[kids[1]].w;
  auto const& c=src[kids[2]].w;auto const& d=src[kids[3]].w;
  auto const& e=src[kids[4]].w;auto const& f=src[kids[5]].w;
#if defined(ORACLE_DEPTH_LIMBS) && defined(ORACLE_CHECK_DEPTH_LIMBS)
  for(int i=activeLimbs;i<LIMBS;i++)if(a[i]||b[i]||c[i]||d[i]||e[i]||f[i])
   throw logic_error("nonzero high limb in narrowed hold sum");
#endif
  unsigned __int128 carry=0;
  for(int i=0;i<activeLimbs;i++){
   // Each addition is widened before evaluation; the column sum
   // of six 64-bit inputs and a carry fits in 67 bits.
   carry+=static_cast<unsigned __int128>(a[i])+b[i]+c[i]+d[i]+e[i]+f[i];
   w[i]=static_cast<uint64_t>(carry);carry>>=64;
  }
  if(carry)throw overflow_error("integer hold sum overflow");
 }
#endif
 Wide scaled(unsigned m)const{Wide r;r.addScaled(*this,m);return r;}
 Wide minus(Wide const& rhs)const{
  Wide r;unsigned borrow=0;
  for(int i=0;i<LIMBS;i++){
   unsigned __int128 sub=static_cast<unsigned __int128>(rhs.w[i])+borrow;
   r.w[i]=static_cast<uint64_t>(static_cast<unsigned __int128>(w[i])-sub);
   borrow=static_cast<unsigned __int128>(w[i])<sub;
  }
  if(borrow)throw logic_error("negative Wide difference");
  return r;
 }
 string decimal()const{
  Wide n=*this;string out;
  do{
   unsigned __int128 rem=0;
   for(int i=LIMBS-1;i>=0;i--){
    unsigned __int128 t=(rem<<64)|n.w[i];
    n.w[i]=static_cast<uint64_t>(t/10);rem=t%10;
   }
   out.push_back('0'+static_cast<char>(rem));
  }while(n!=Wide());
  reverse(out.begin(),out.end());return out;
 }
};

constexpr array<unsigned,6> POW6={1,6,36,216,1296,7776};
using Values=array<Wide,252>;
array<Wide,3*MAX_TURNS+1> denom;
#ifdef ORACLE_PACKED_STATE_KEY
#if !defined(ORACLE_COMPACT_REWARD_STATE) || defined(ORACLE_NEUTRAL_SLOTS)
#error "packed memo keys require the compact state without neutral slots"
#endif
// Canonical state fields: slots 0..4, progress 0..T[j] or DEAD,
// bonus phase 0..499 or BONUS_LOCKED, and the two survival flags.
static_assert(T[0]<127 && T[1]<127 && T[2]<127 && T[3]<127);
static_assert(7*3 + 4*7 + 9 + 2 == 60);
uint64_t memoKey(State const& s){
 uint64_t key=0;
 for(unsigned i=0;i<7;i++)key|=uint64_t(s.k[i])<<(3*i);
 for(unsigned j=0;j<4;j++)key|=uint64_t(s.p[j]==DEAD?127:s.p[j])<<(21+7*j);
 key|=uint64_t(s.total==BONUS_LOCKED?511:s.total)<<49;
 key|=uint64_t(s.alive)<<58;
#ifdef ORACLE_CHECK_PACKED_STATE_KEY
 State out;
 for(unsigned i=0;i<7;i++){
  out.k[i]=(key>>(3*i))&7;
  if(s.k[i]>4)throw logic_error("slot count outside packed key domain");
 }
 for(unsigned j=0;j<4;j++){
  const auto q=(key>>(21+7*j))&127;
  out.p[j]=q==127?DEAD:q;
  if(s.p[j]!=DEAD&&s.p[j]>T[j])throw logic_error("progress outside packed key domain");
 }
 const auto phase=(key>>49)&511;
 out.total=phase==511?BONUS_LOCKED:phase;
 out.alive=(key>>58)&3;
 if((s.total!=BONUS_LOCKED&&s.total>=500)||!(out==s)||key>>60)
  throw logic_error("packed Bellman key failed lossless check");
#endif
 return key;
}
struct PackedHash {
 size_t operator()(uint64_t x)const noexcept{
  x=(x^(x>>30))*0xbf58476d1ce4e5b9ULL;
  x=(x^(x>>27))*0x94d049bb133111ebULL;
  return x^(x>>31);
 }
};
#ifdef ORACLE_FLAT_VALUE_MEMO
// Keep the probes compact, and store expensive wide values only for
// occupied entries. Zero index denotes empty, independently of key bits.
class FlatValueMemo {
 struct Slot { uint64_t key=0; uint32_t index=0; };
 vector<Slot> slots;
 vector<Wide> values;
 size_t position(uint64_t key) const {
  const size_t mask=slots.size()-1;
  size_t i=PackedHash{}(key)&mask;
  while(slots[i].index&&slots[i].key!=key)i=(i+1)&mask;
  return i;
 }
 void grow(){
  vector<Slot> old;
  slots.swap(old);
  slots.resize(old.empty()?1024:old.size()*2);
  for(auto const& s:old)if(s.index)slots[position(s.key)]=s;
 }
public:
 size_t size() const { return values.size(); }
 void clear(){ slots.clear(); values.clear(); }
 const Wide* lookup(uint64_t key) const {
  if(slots.empty())return nullptr;
  const auto i=slots[position(key)].index;
  return i?&values[i-1]:nullptr;
 }
 void emplace(uint64_t key,Wide const& q){
  if(slots.empty()||values.size()*2>=slots.size())grow();
  auto& slot=slots[position(key)];
  if(slot.index||values.size()>=numeric_limits<uint32_t>::max())
   throw logic_error("flat Bellman memo insertion");
  values.push_back(q);
  slot={key,static_cast<uint32_t>(values.size())};
 }
};
FlatValueMemo memo;
#else
unordered_map<uint64_t,Wide,PackedHash> memo;
#endif
#else
#ifdef ORACLE_FLAT_VALUE_MEMO
#error "flat Bellman memo requires packed keys"
#endif
State const& memoKey(State const& s){return s;}
unordered_map<State,Wide,Hash> memo;
#endif
size_t active=0;
#ifdef ORACLE_CONSTANT_STOPS
size_t constantStates=0;
#endif
Wide value(State const& s);

#ifdef ORACLE_PROFILE_PHASES
// This opt-in profile times the inner Bellman phases, not app latency.
// Child calls have their own counters; subtract them from their parent's stop time.
using ProfileClock=chrono::steady_clock;
uint64_t nsSince(ProfileClock::time_point from){
 return chrono::duration_cast<chrono::nanoseconds>(ProfileClock::now()-from).count();
}
struct PhaseTotals {
 uint64_t stop=0,hold=0,choose=0,reduce=0,states=0;
};
array<PhaseTotals,MAX_TURNS+1> profile;
uint64_t* profileStopChildren=nullptr;
PhaseTotals* profileReroll=nullptr;
#endif

#ifdef ORACLE_LOCAL_SCORE_CANON
#if !defined(ORACLE_COMPACT_REWARD_STATE) || defined(ORACLE_NEUTRAL_SLOTS) || defined(ORACLE_BONUS_SCORE_LATTICE) || defined(ORACLE_BONUS_ATTAINABLE_SUM)
#error "local score normalization requires the plain compact score quotient"
#endif
// The canonical parent already encodes every other category. An edge
// changes one row, one survival flag at most, and the shared bonus phase.
pair<State,int> localScoreAdvance(State s,int c,int score,int parentMax){
#ifdef ORACLE_CHECK_LOCAL_SCORE_CANON
 const auto ref=advance(s,c,score);
#endif
 int reward=0;
 if(s.total!=BONUS_LOCKED){
  reward=bonus(s.total+score)-bonus(s.total);
  s.total=phase(s.total+score);
  const int next=s.total<300?300:s.total<350?350:s.total<400?400:s.total<450?450:500;
  if(s.total+parentMax-M[c]<next)s.total=BONUS_LOCKED;
 }
 --s.k[c];
 const int j=pi(c);
 if(j>=0&&s.p[j]!=DEAD){
  const int points=s.p[j]+score;
  if(points>=T[j]){s.p[j]=DEAD;reward+=2;}
  else s.p[j]=points+s.k[c]*M[c]<T[j]?DEAD:points;
 }
 if(c==3||c==4){
  const unsigned bit=1u<<(c-3);
  if(!score)s.alive&=~bit;
  if(!s.k[c]){
   if(s.alive&bit)reward+=c==3?4:3;
   s.alive&=~bit;
  }
 }
 if(c==6&&score>0)reward+=2;
#ifdef ORACLE_CHECK_LOCAL_SCORE_CANON
 if(!(s==ref.first)||reward!=ref.second)throw logic_error("local score state or reward mismatch");
#endif
 return {s,reward};
}
#endif

Wide scored(State const& s,int cat,int points
#ifdef ORACLE_LOCAL_SCORE_CANON
 ,int parentMax=-1
#endif
){
#ifdef ORACLE_LOCAL_SCORE_CANON
 auto [next,inc]=parentMax>=0?localScoreAdvance(s,cat,points,parentMax):advance(s,cat,points);
#else
 auto [next,inc]=advance(s,cat,points);
#endif
 if(inc<0)throw logic_error("negative incremental reward");
#ifdef ORACLE_PROFILE_PHASES
 auto* const parent=profileStopChildren;
 const auto childStart=parent?ProfileClock::now():ProfileClock::time_point{};
#endif
 Wide out=value(next);
#ifdef ORACLE_PROFILE_PHASES
 if(parent)*parent+=nsSince(childStart);
#endif
 out.addScaled(denom[3*remaining(next)],static_cast<unsigned>(inc));
 return out;
}

Values stops(State const& s){
 Values out;
#ifdef ORACLE_LOCAL_SCORE_CANON
 int parentMax=0;
 for(int c=0;c<7;c++)parentMax+=s.k[c]*M[c];
#endif
#ifdef ORACLE_NEUTRAL_SLOTS
 if(s.neutral)out.fill(scored(s,-1,0));
#endif
 for(int c=0;c<7;c++)if(s.k[c]){
  array<Wide,51> v;
  array<bool,51> seen{};
  for(int i=0;i<252;i++){
   int sc=tableScore[c][i];
   if(!seen[sc]){
    v[sc]=scored(s,c,sc
#ifdef ORACLE_LOCAL_SCORE_CANON
     ,parentMax
#endif
    );
    seen[sc]=true;
   }
   if(out[i]<v[sc])out[i]=v[sc];
  }
 }
 return out;
}

Wide holdValue(Hold const& h,Values const& previous){
 Wide total;
 for(auto [di,m]:h.out)total.addScaled(previous[di],m);
 return total.scaled(POW6[5-h.n]);
}

#ifdef ORACLE_HOLD_LATTICE
struct HoldLattice {
 array<array<int,6>,210> children{};
 array<int,210> order{};
 HoldLattice(){
  map<Hist,int> index;
  for(int h=0;h<(int)holds.size();++h){index.emplace(holds[h].h,h);order[h]=h;}
  sort(order.begin(),order.end(),[](int a,int b){return holds[a].n<holds[b].n;});
  for(int h:order)for(int f=0;f<6;++f){
   auto next=holds[h].h;++next[f];
   children[h][f]=holds[h].n==1?diceID.at(next):index.at(next);
  }
 }
};
array<Wide,210> latticeHoldValues(Values const& previous){
 static const HoldLattice lattice;
 array<Wide,210> subtotal,values;
 for(int h:lattice.order){
  auto const& kids=lattice.children[h];
  auto& value=subtotal[h];
#ifdef ORACLE_BATCH_UNIT_HOLDS
  if(holds[h].n==1)value.sumSix(previous,kids);
  else value.sumSix(subtotal,kids);
#else
  if(holds[h].n==1){
   for(int child:kids)value.addScaled(previous[child],1u);
  }else{
   for(int child:kids)value.addScaled(subtotal[child],1u);
  }
#endif
  values[h]=value.scaled(POW6[5-holds[h].n]);
 }
 return values;
}
#ifdef ORACLE_CHECK_HOLD_LATTICE
void checkHoldLattice(){
 for(int pattern=0;pattern<4;++pattern){
  Values previous;
  for(int i=0;i<252;++i){
   const uint64_t value=pattern==0?0:pattern==1?37:pattern==2?(i==113?1:0):((i+73)*997)%349;
   previous[i]=Wide(value);
   if(pattern==3) previous[i].w[LIMBS-2]=value*123456789ULL;
  }
  auto lattice=latticeHoldValues(previous);
  for(int h=0;h<(int)holds.size();++h)
   if(lattice[h]!=holdValue(holds[h],previous))throw logic_error("hold lattice coefficient mismatch");
 }
}
#endif
#endif

#ifdef ORACLE_HOLD_MAX_LATTICE
// The set of strict submultisets of a five-die roll is the union
// of the (inclusive) submultisets of its distinct four-die parents.
// Propagate only indices, not whole numerators. Tie handling at
// the root is unchanged, as the recursion propagates values only.
struct HoldMaxLattice {
 struct Parents {array<int,6> ids{}; unsigned size=0;};
 array<Parents,210> holdParents;
 array<Parents,252> rollParents;
 array<int,210> order{};
 HoldMaxLattice(){
  map<Hist,int> index;
  for(size_t h=0;h<holds.size();++h){index.emplace(holds[h].h,h);order[h]=h;}
  sort(order.begin(),order.end(),[](int a,int b){return holds[a].n>holds[b].n;});
  auto fill=[&](Parents& parents,Hist h){
   for(size_t f=0;f<h.size();++f)if(h[f]){
    --h[f];parents.ids[parents.size++]=index.at(h);++h[f];
   }
  };
  for(int h:order)fill(holdParents[h],holds[h].h);
  for(size_t i=0;i<dice.size();++i)fill(rollParents[i],dice[i]);
 }
};
#ifdef ORACLE_HOLD_FIXED_COMPARE
#ifndef ORACLE_DEPTH_LIMBS
#error "fixed-width hold comparisons require per-depth active limbs"
#endif
template<int N> bool fixedLess(Wide const& a,Wide const& b){
 static_assert(N>=0&&N<=LIMBS);
 if constexpr(N==0)return false;
 else if(a.w[N-1]!=b.w[N-1])return a.w[N-1]<b.w[N-1];
 else return fixedLess<N-1>(a,b);
}
template<int N> bool holdLess(Wide const& a,Wide const& b){
 if constexpr(N==0)return a<b;
 else{
  const bool less=fixedLess<N>(a,b);
#ifdef ORACLE_CHECK_HOLD_FIXED_COMPARE
  if(less!=(a<b))throw logic_error("fixed-width hold comparison mismatch");
#endif
  return less;
 }
}
#else
template<int N> bool holdLess(Wide const& a,Wide const& b){return a<b;}
#endif

HoldMaxLattice const& holdMaxTopology(){
 static const HoldMaxLattice lattice;
 return lattice;
}

template<int N=0>
Values holdMaxImplementation(array<Wide,210> const& holdQ,Values const& stop,unsigned stopScale){
 auto const& lattice=holdMaxTopology();
 array<int,210> argmax;
 for(int h:lattice.order){
  int best=h;
  const auto& p=lattice.holdParents[h];
  for(unsigned j=0;j<p.size;++j){
   const int alt=argmax[p.ids[j]];
   if(holdLess<N>(holdQ[best],holdQ[alt]))best=alt;
  }
  argmax[h]=best;
 }
 Values out;
 for(size_t i=0;i<dice.size();++i){
  const auto& p=lattice.rollParents[i];
  int best=argmax[p.ids[0]];
  for(unsigned j=1;j<p.size;++j){
   const int alt=argmax[p.ids[j]];
   if(holdLess<N>(holdQ[best],holdQ[alt]))best=alt;
  }
  out[i]=stop[i].scaled(stopScale);
  if(holdLess<N>(out[i],holdQ[best]))out[i]=holdQ[best];
#ifdef ORACLE_CHECK_HOLD_MAX_LATTICE
  Wide ref=stop[i].scaled(stopScale);
  for(int hi:holdIds[i])if(ref<holdQ[hi])ref=holdQ[hi];
  if(!(ref==out[i]))throw logic_error("hold maximum lattice differs from legal-hold scan");
#endif
 }
 return out;
}
Values holdMaxLattice(array<Wide,210> const& holdQ,Values const& stop,unsigned stopScale){
#ifdef ORACLE_HOLD_FIXED_COMPARE
 // Dispatch once per whole histogram table, not once per comparison.
 switch(activeLimbs){
  case 1:return holdMaxImplementation<1>(holdQ,stop,stopScale);
  case 2:return holdMaxImplementation<2>(holdQ,stop,stopScale);
  case 3:return holdMaxImplementation<3>(holdQ,stop,stopScale);
  case 4:return holdMaxImplementation<4>(holdQ,stop,stopScale);
  default:break;
 }
#endif
 return holdMaxImplementation(holdQ,stop,stopScale);
}

#endif

Values reroll(Values const& previous,Values const& stop,unsigned stopScale){
#ifdef ORACLE_PROFILE_PHASES
 const auto holdStart=ProfileClock::now();
#endif
#ifdef ORACLE_HOLD_LATTICE
 auto holdQ=latticeHoldValues(previous);
#else
 array<Wide,210> holdQ;
 for(int hi=0;hi<(int)holds.size();hi++)holdQ[hi]=holdValue(holds[hi],previous);
#endif
#ifdef ORACLE_PROFILE_PHASES
 if(profileReroll)profileReroll->hold+=nsSince(holdStart);
 const auto chooseStart=ProfileClock::now();
#endif
#ifdef ORACLE_HOLD_MAX_LATTICE
 auto out=holdMaxLattice(holdQ,stop,stopScale);
#else
 Values out;
 for(int i=0;i<252;i++){
  out[i]=stop[i].scaled(stopScale);
  for(int hi:holdIds[i])if(out[i]<holdQ[hi])out[i]=holdQ[hi];
 }
#endif
#ifdef ORACLE_PROFILE_PHASES
 if(profileReroll)profileReroll->choose+=nsSince(chooseStart);
#endif
 return out;
}

Wide value(State const& s){
 if(!remaining(s))return Wide();
 const auto& key=memoKey(s);
#ifdef ORACLE_FLAT_VALUE_MEMO
 if(const auto* q=memo.lookup(key))return *q;
#else
 auto it=memo.find(key);if(it!=memo.end())return it->second;
#endif
 if(memo.size()+active>=static_cast<size_t>(limitStates))
  throw runtime_error("EXACT_RESOURCE_LIMIT_NO_FALLBACK");
 ++active;
#ifdef ORACLE_DEPTH_LIMBS
 const LimbScope limbs(remaining(s));
#endif
#ifdef ORACLE_PROFILE_PHASES
 auto& phases=profile[remaining(s)];
 ++phases.states;
 uint64_t childTime=0;
 auto* const parent=profileStopChildren;
 profileStopChildren=&childTime;
 const auto stopStart=ProfileClock::now();
#endif
 auto stop=stops(s);
#ifdef ORACLE_PROFILE_PHASES
 phases.stop+=nsSince(stopStart)-childTime;
 profileStopChildren=parent;
#endif
#ifdef ORACLE_CONSTANT_STOPS
 // A constant exact stop table remains constant after any hold:
 // total multiplicity, including the denominator scale, is D per roll.
 // The two rerolls and the first roll therefore multiply it by D^3.
 if(all_of(next(stop.begin()),stop.end(),[&](Wide const& q){return q==stop[0];})){
  auto out=stop[0].scaled(D*D).scaled(D);
  ++constantStates;
  memo.emplace(key,out);--active;return out;
 }
#endif
#ifdef ORACLE_PROFILE_PHASES
 profileReroll=&phases;
#endif
 auto one=reroll(stop,stop,D);
 auto two=reroll(one,stop,D*D);
#ifdef ORACLE_PROFILE_PHASES
 profileReroll=nullptr;
 const auto reduceStart=ProfileClock::now();
#endif
 Wide out;
 for(int i=0;i<252;i++)out.addScaled(two[i],multiplicity[i]);
#ifdef ORACLE_PROFILE_PHASES
 phases.reduce+=nsSince(reduceStart);
#endif
 memo.emplace(key,out);--active;return out;
}

#ifdef ORACLE_WHOLE_TURN_PLAN
string histKey(Hist const& h){
 string key;for(unsigned char n:h)key+=char('0'+n);return key;
}

// The root's stop table is already solved for all roll outcomes.
// The accrued offset is constant within a stage and cannot affect ties.
string wholeTurnPlan(State const& s,Values const& stop,Values const& one){
 const auto solvedStates=memo.size();
 array<Wide,210> holdQ;
 for(size_t h=0;h<holds.size();++h)holdQ[h]=holdValue(holds[h],stop);
 ostringstream json;
 json<<"[";
 for(int r=0;r<=1;++r){
  if(r)json<<",";
  json<<"{";
  for(int i=0;i<252;++i){
   if(i)json<<",";
   json<<'"'<<histKey(dice[i])<<"\":[";
   bool first=true;
   auto emit=[&](string const& action){
    if(!first)json<<",";
    first=false;
    json<<'"'<<action<<'"';
   };
   auto const& best=r?one[i]:stop[i];
   for(int c=0;c<7;++c)if(s.k[c]){
    int sc=tableScore[c][i];
    auto value=scored(s,c,sc);
    if(r)value=value.scaled(D);
    if(!(value<best)&&!(best<value))emit("score:"+to_string(c)+":"+to_string(sc));
   }
   if(r)for(int h:holdIds[i]){
    auto const& value=holdQ[h];
    if(!(value<best)&&!(best<value))emit("hold:"+histKey(holds[h].h));
   }
   if(first)throw logic_error("no optimal plan action");
   json<<"]";
  }
  json<<"}";
 }
 json<<"]";
 if(memo.size()!=solvedStates)throw logic_error("whole-turn export expanded memo");
 return json.str();
}
#endif

#if defined(ORACLE_WHOLE_TURN_SCORE_VALUES) && !defined(ORACLE_STOP_VALUES)
#error "whole-turn score-value export requires a stop-values build"
#endif
#ifdef ORACLE_STOP_VALUES
// All successor states already occur in stops(s). Export their exact
// payoff numerators once per score/category, not once per dice histogram.
string finalScoreValues(State const& s,int accruedShifted){
 const auto solvedStates=memo.size();
 auto const& den=denom[3*(remaining(s)-1)];
 auto shift=den.scaled(2);
 ostringstream json;
 json<<"{";
 bool first=true;
 for(int c=0;c<7;++c)if(s.k[c]){
  array<bool,51> seen{};
  for(int sc:tableScore[c])if(!seen[sc]){
   seen[sc]=true;
   auto v=scored(s,c,sc);
   v.addScaled(den,static_cast<unsigned>(accruedShifted));
   if(!first)json<<",";
   first=false;
   json<<"\"score:"<<c<<":"<<sc<<"\":\""<<(v<shift?"-":"")
       <<(v<shift?shift.minus(v):v.minus(shift)).decimal()<<"\"";
  }
 }
 if(memo.size()!=solvedStates)throw logic_error("score-value export expanded memo");
 json<<"}";
 return json.str();
}
#endif

int solve(Input const& input,Hist const& hist,int r,chrono::steady_clock::time_point started){
#ifdef ORACLE_REPORT_PEAK_RSS
 // On Linux ru_maxrss is KiB. Report even when the state cap unwinds solve.
 std::atexit([]{
  struct rusage usage{};
  if(getrusage(RUSAGE_SELF,&usage)==0)
   std::fprintf(stderr,"ORACLE_PEAK_RSS_KIB=%ld\n",usage.ru_maxrss);
 });
#endif
 for(auto k:input.k)if(k<0||k>4)throw runtime_error("invalid category capacity");
 for(int j=0;j<4;j++)if(input.p[j]<0||input.p[j]>4*M[j<3?j:5])throw runtime_error("invalid category subtotal");
 if(input.st<0||input.st>4-input.k[3]||input.fh<0||input.fh>4-input.k[4]||
    input.ba<0||input.ba>4-input.k[6]||input.total<0||input.total>820||limitStates<=0)
  throw runtime_error("invalid integer-tail input");
 State s=shape(input);int n=remaining(s);
 if(n<1||n>MAX_TURNS)throw runtime_error("integer-tail solver supports 1 to "+to_string(MAX_TURNS)+" turns");
 int id=diceID.at(hist);
#if defined(ORACLE_HOLD_LATTICE) && defined(ORACLE_CHECK_HOLD_LATTICE)
 checkHoldLattice();
#endif
 denom[0]=Wide(1);
 for(size_t i=1;i<denom.size();i++)denom[i]=denom[i-1].scaled(D);
#ifdef ORACLE_DEPTH_LIMBS
 const LimbScope limbs(n);
#endif
 Wide const& rootDen=denom[3*(n-1)+r];
 // For legal scorecards the accrued Big Points are at least -2. Do all
 // root arithmetic with a common +2 shift; then emit signed numerators.
 const int accruedShifted=secured(input)+2;
 map<string,Wide> q;
 for(int c=0;c<7;c++)if(s.k[c]){
  int sc=score(c,hist);
  const unsigned rootStopScale=r==0?1:r==1?D:D*D;
  q["score:"+to_string(c)+":"+to_string(sc)]=scored(s,c,sc).scaled(rootStopScale);
 }
#ifdef ORACLE_WHOLE_TURN_PLAN
 string plan;
#endif
#ifdef ORACLE_BEFORE_ROLL
 string beforeRollNumerator;
#endif
 if(r){
  auto stop=stops(s);
  auto previous=r==1?stop:reroll(stop,stop,D);
#ifdef ORACLE_BEFORE_ROLL
  if(r==2){
   // Integrate over the first roll as well as both optional rerolls.
   auto two=reroll(previous,stop,D*D);
   auto const& den=denom[3*n];
   Wide out;
   for(int i=0;i<252;i++)out.addScaled(two[i],multiplicity[i]);
   out.addScaled(den,static_cast<unsigned>(accruedShifted));
   auto shift=den.scaled(2);
   beforeRollNumerator=(out<shift?"-":"")+(out<shift?shift.minus(out):out.minus(shift)).decimal();
  }
#endif
#ifdef ORACLE_WHOLE_TURN_PLAN
  if(r==2)plan=wholeTurnPlan(s,stop,previous);
#endif
  for(int hi:holdIds[id]){
   string name="hold:";for(auto v:holds[hi].h)name+=to_string((int)v);
   q[name]=holdValue(holds[hi],previous);
  }
 }
#ifdef ORACLE_STOP_VALUES
 string scoreValues;
 if(r==1
#ifdef ORACLE_WHOLE_TURN_SCORE_VALUES
    ||r==2
#endif
 )scoreValues=finalScoreValues(s,accruedShifted);
#endif
 const Wide shift=rootDen.scaled(2);
 auto elapsed=chrono::duration<double>(chrono::steady_clock::now()-started).count();
 cout<<setprecision(17)<<"{\"status\":\"EXACT_INTEGER\",\"remaining\":"<<n
  <<",\"states\":"<<memo.size()<<",\"seconds\":"<<elapsed
#ifdef ORACLE_CONSTANT_STOPS
  <<",\"constantStates\":"<<constantStates
#endif
  <<",\"denominator\":\""<<rootDen.decimal()<<"\",\"numerators\":{";
 bool first=true;
 for(auto& [key,v]:q){
  v.addScaled(rootDen,static_cast<unsigned>(accruedShifted));
  if(!first)cout<<",";
  first=false;
  cout<<"\""<<key<<"\":\""<<(v<shift?"-":"")
   <<(v<shift?shift.minus(v):v.minus(shift)).decimal()<<"\"";
 }
 cout<<"}";
#ifdef ORACLE_BEFORE_ROLL
 if(!beforeRollNumerator.empty())
  cout<<",\"beforeRollNumerator\":\""<<beforeRollNumerator<<"\",\"beforeRollDenominator\":\""<<denom[3*n].decimal()<<"\"";
#endif
#ifdef ORACLE_WHOLE_TURN_PLAN
 if(!plan.empty())cout<<",\"laterRolls\":"<<plan;
#endif
#ifdef ORACLE_STOP_VALUES
 if(!scoreValues.empty())cout<<",\"finalScoreValues\":"<<scoreValues;
#endif
#ifdef ORACLE_PROFILE_PHASES
 cout<<",\"phases\":[";
 bool firstPhase=true;
 for(size_t depth=1;depth<profile.size();depth++){
  const auto& p=profile[depth];
  if(!p.states)continue;
  if(!firstPhase)cout<<",";
  firstPhase=false;
  cout<<"{\"depth\":"<<depth<<",\"states\":"<<p.states
   <<",\"stop\":"<<p.stop<<",\"hold\":"<<p.hold<<",\"choose\":"<<p.choose
   <<",\"reduce\":"<<p.reduce<<"}";
 }
 cout<<"]";
#endif
 cout<<"}\n";
 return 0;
}
} // namespace integer_tail
