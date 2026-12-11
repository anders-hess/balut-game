// Offline bench adapter; do not change the default single-position solver.
#define main oracle_single_position_main
#include "../oracle-v47/exact_reachable.cpp"
#undef main

int main(int argc,char** argv){
 using integer_tail::memo;
 using integer_tail::active;
 if(argc!=2||(string(argv[1])!="cold"&&string(argv[1])!="shared"))return 2;
 const bool shared=string(argv[1])=="shared";
#ifdef ORACLE_RESEARCH_DEEP_BATCH
 static_assert(integer_tail::MAX_TURNS>=10);
 constexpr size_t hardCap=500000;
 constexpr int maxPerBoard=250000;
 const auto validHorizon=[](int n){return n==4||(n>=7&&n<=10);};
#else
 constexpr size_t hardCap=200000;
 constexpr int maxPerBoard=100000;
 const auto validHorizon=[](int n){return n==4||n==5||n==7;};
#endif
 ios::sync_with_stdio(false);
 init();
 string line;
 int depth=0;
 while(getline(cin,line)){
  istringstream row(line);
  Input input{};
  int perBoard=0;
  bool good=true;
  for(int& v:input.k)good=bool(row>>v)&&good;
  for(int& v:input.p)good=bool(row>>v)&&good;
  good=bool(row>>input.st>>input.fh>>input.ba>>input.total>>perBoard)&&good;
  string extra;
  int remaining=0;
  for(int v:input.k){if(v<0||v>4)good=false;else remaining+=v;}
  if(!good||(row>>extra)||perBoard<1||perBoard>maxPerBoard||!validHorizon(remaining)){
   cerr<<"invalid exact batch request\n";return 2;
  }
  const bool cleared=!shared||depth!=remaining||memo.size()+size_t(perBoard)>hardCap;
  if(cleared)memo.clear();
  depth=remaining;
  const auto before=memo.size();
  limitStates=int(before)+perBoard;
  Hist h{1,1,1,1,1,0};
  ostringstream capture;
  auto* old=cout.rdbuf(capture.rdbuf());
  try{
   if(active)throw logic_error("dirty recursion counter");
   integer_tail::solve(input,h,2,chrono::steady_clock::now());
  }catch(const runtime_error& e){
   cout.rdbuf(old);
   if(string(e.what())!="EXACT_RESOURCE_LIMIT_NO_FALLBACK"){cerr<<e.what()<<'\n';return 2;}
   memo.clear();active=0;depth=0;
   cout<<"{\"status\":\"STATE_LIMIT\"}\n";
   continue;
  }catch(...){cout.rdbuf(old);throw;}
  cout.rdbuf(old);
  if(active||memo.size()>hardCap||memo.size()<before)return 2;
  auto response=capture.str();
  if(response.empty()||response.back()!='\n')return 2;
  response.pop_back();
  cout<<"{\"memoBefore\":"<<before<<",\"cleared\":"<<(cleared?"true":"false")
      <<",\"exact\":"<<response<<"}\n";
 }
}
