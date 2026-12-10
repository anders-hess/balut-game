#define main oracle_held_out_main
#include "../oracle-v47/exact_reachable.cpp"
#undef main

int main(){
 init();
 unsigned profiles=0, responses=0;
 for(unsigned code=0;code<bonusProfiles.size();code++){
  array<int,7> slots{};
  unsigned n=0;
  for(unsigned c=0;c<7;c++)n+=(slots[c]=(code/SLOT_RADIX[c])%5);
  if(n>4)continue;
  // Independently enumerate achievable partial sums as sets. A zero
  // addition means leaving that slot unplayed, even in Choice.
  set<int> sums={0};
  for(unsigned c=0;c<7;c++){
   set<int> scores={0};
   scores.insert(tableScore[c].begin(),tableScore[c].end());
   for(int i=0;i<slots[c];i++){
    set<int> next;
    for(int s:sums)for(int value:scores)next.insert(s+value);
    sums.swap(next);
   }
  }
  const auto& q=bonusProfile(code);
  if(q.sums.count()!=sums.size())throw logic_error("sum count");
  for(int s:sums)if(!q.sums.test(s))throw logic_error("missing score sum");
  for(int t=0;t<500;t++){
   int rep=q.phase[t];
   if(rep>t||q.phase[rep]!=rep)throw logic_error("invalid representative");
   for(int s:sums) {
    if(bonus(t+s)!=bonus(rep+s))throw logic_error("changed bonus response");
    responses++;
   }
  }
  profiles++;
 }
 const auto& choice=bonusProfile(SLOT_RADIX[5]);
 if(choice.phase[296]!=295||choice.phase[297]!=295||choice.phase[300]!=300)
  throw logic_error("Choice score gap was not merged");
 cout<<"PASS: "<<profiles<<" remaining-slot profiles and "<<responses<<" exact bonus responses\n";
}
