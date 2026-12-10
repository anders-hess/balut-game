// Research preflight, not a Big Point evaluator. Share the native scoring
// and state quotient; do not make a second copy of the game rules.
#define main oracle_reference_main
#include "../oracle-v47/exact_reachable.cpp"
#undef main

#if defined(ORACLE_FLAT_COUNT_KEYS) && !defined(ORACLE_PACKED_STATE_KEY)
#error "flat preflight requires exact packed keys"
#endif
#ifdef ORACLE_FLAT_COUNT_KEYS
struct FlatKeys {
 vector<uint64_t> slots;size_t used=0;
 explicit FlatKeys(size_t cap):slots(bit_ceil(2*(cap+1)),0){}
 bool insert(uint64_t key){
  if(!key)throw logic_error("terminal key reached nonterminal count");
  const size_t mask=slots.size()-1;
  for(size_t i=integer_tail::PackedHash{}(key)&mask;;i=(i+1)&mask){
   auto& cell=slots[i];
   if(cell==key)return false;
   if(!cell){cell=key;++used;return true;}
  }
 }
 size_t size()const{return used;}
};
#endif

int main(int argc,char** argv){
 try{
  if(argc!=23)throw runtime_error("expected native probe arguments");
  Input x;int off=1;
  for(auto& k:x.k){k=stoi(argv[off++]);if(k<0||k>4)throw runtime_error("capacity");}
  for(int j=0;j<4;j++){x.p[j]=stoi(argv[off++]);if(x.p[j]<0||x.p[j]>4*M[j<3?j:5])throw runtime_error("subtotal");}
  x.st=stoi(argv[off++]);x.fh=stoi(argv[off++]);x.ba=stoi(argv[off++]);x.total=stoi(argv[off++]);
  (void)histFromArgs(argv,off);off+=5;
  if(stoi(argv[off++])!=2)throw runtime_error("first rolls only");
  const auto cap=stoi(argv[off++]);
  if(cap<1||cap>1000000||x.st<0||x.st>4-x.k[3]||x.fh<0||x.fh>4-x.k[4]||
     x.ba<0||x.ba>4-x.k[6]||x.total<0||x.total>820)throw runtime_error("invalid input");
  const auto root=shape(x);
  const int turns=remaining(root);
  if(turns<9||turns>11)throw runtime_error("expected nine through eleven turns");
  // Only scoring edges change the scorecard. Every native score value is
  // considered from every open category by stops(). Traverse those edges
  // once per canonical card. Exclude the root and terminal cards, neither
  // of which is entered in the independently measured native value memo.
  vector<Hist> rolls;enumerate(5,0,{},rolls);
  array<vector<int>,7> scores;
  for(int c=0;c<7;c++){
   array<bool,51> seen{};
   for(auto const& h:rolls)seen[score(c,h)]=true;
   for(int s=0;s<(int)seen.size();s++)if(seen[s])scores[c].push_back(s);
  }
#ifdef ORACLE_FLAT_COUNT_KEYS
  FlatKeys seen(cap);
  auto insert=[&](State const& s){return seen.insert(integer_tail::memoKey(s));};
#elif defined(ORACLE_PACKED_STATE_KEY)
  unordered_set<uint64_t,integer_tail::PackedHash> seen;seen.reserve(cap+1);
  auto insert=[&](State const& s){return seen.insert(integer_tail::memoKey(s)).second;};
#else
  unordered_set<State,Hash> seen;seen.reserve(cap+1);
  auto insert=[&](State const& s){return seen.insert(s).second;};
#endif
  auto visit=[&](auto&& self,State const& s,int depth)->bool{
   if(depth<=1)return true;
   for(int c=0;c<7;c++)if(s.k[c])for(const int score:scores[c]){
    auto next=advance(s,c,score).first;
    if(!insert(next))continue;
    if(seen.size()>(size_t)cap||!self(self,next,depth-1))return false;
   }
   return true;
  };
  const bool fits=visit(visit,root,turns);
  cout<<"{\"status\":\""<<(fits?"FITS_COUNT":"EXCEEDS_COUNT")<<"\",\"states\":"<<seen.size()<<"}\n";
  return 0;
 }catch(exception const& e){cerr<<e.what()<<'\n';return 2;}
}
