------------------------------ MODULE TrainYard ------------------------------
(* Trains at the switches of a terminus with three platforms, and on a stretch *)
(* that both directions use. One step of a train is one move from one place    *)
(* where it can stop to the next. The rules are those of separation.ts, and    *)
(* CodeRules holds the answers of the compiled file for every pair of places.  *)
EXTENDS Naturals, Sequences, FiniteSets, TLC, CodeRules

CONSTANTS Trains, Kinds,
  Again,      (* Trains come back after they leave, for the check on waiting for ever. *)
  Clears,     (* clearOfSwitches: no train enters switches that it can't leave again. *)
  Platforms,  (* berthDistance: no train passes the last switches to a taken platform. *)
  Switches,   (* crossingDistance: no train enters switches where another one is. *)
  Starts      (* occupied: no train starts at a platform that another one is on its way to. *)

VARIABLES kind, route, at
vars == <<kind, route, at>>

(* A route is a direction and a track. Its places, in order. Q1 is right before the switches. *)
Places(r) ==
  CASE r[1] = "in"   -> <<"Q2", "Q1", "Y0", "Y1", "YL", "B">>
    [] r[1] = "out"  -> <<"B", "X1", "XL", "O1", "O2">>
    [] r[1] \in {"east", "west"} -> <<"Q2", "Q1", "S", "O1", "O2">>
(* Way in 4 is that of another line, which ends on track 1 over switches of its own. *)
Routes == {<<"in", k>> : k \in 1..4} \cup {<<"out", k>> : k \in 1..3} \cup {<<"east", 0>>, <<"west", 0>>}
Track(r) == IF r[2] = 4 THEN 1 ELSE r[2]
Last(r) == Len(Places(r))
Yard(r) == r[1] \in {"in", "out"}

(* The way in to track 3 parts from the others before the way out crosses them. *)
Crosses(a, b) == ~(a[2] = 3 /\ b[2] \in {1, 2})
Side(k) == IF k \in {3, 4} THEN k ELSE 1
Line(k) == IF k = 4 THEN 4 ELSE 1

(* The rails under a train. Trains in one direction keep apart by these. *)
Rails(r, i) ==
  LET p == Places(r)[i] k == r[2] IN
  CASE r[1] = "in" ->
         (CASE p = "YL" -> {<<"in", "Y1", Side(k)>>, <<"lead", Track(r)>>}
            [] p = "B" -> {<<"berth", Track(r)>>}
            [] p \in {"Y0", "Y1"} -> {<<"in", p, Side(k)>>}
            [] OTHER -> {<<"in", p, Line(k)>>})
    [] r[1] = "out" ->
         (CASE p = "B" -> {<<"berth", k>>}
            [] p = "X1" -> {<<"out", p, k>>}
            [] p = "XL" -> {<<"out", p, k>>}
            [] OTHER -> {<<"out", p>>})
    [] OTHER -> {<<r[1], p>>}

(* The parts of the switches that it is in. Trains that come the other way or cross them must keep out. *)
InLead(r, i) == \/ r[1] = "in" /\ Places(r)[i] \in {"YL", "B"}
                \/ r[1] = "out" /\ Places(r)[i] \in {"B", "X1", "XL"}
InLadder(r, i) == \/ r[1] = "in" /\ Places(r)[i] \in {"Y0", "Y1", "YL"}
                  \/ r[1] = "out" /\ Places(r)[i] = "XL"
Meets(r, i, q, j) ==
  \/ {r[1], q[1]} = {"in", "out"} /\ Track(r) = Track(q) /\ InLead(r, i) /\ InLead(q, j)
  \/ r[1] = "in" /\ q[1] = "out" /\ Crosses(r, q) /\ InLadder(r, i) /\ InLadder(q, j)
  \/ r[1] = "out" /\ q[1] = "in" /\ Crosses(q, r) /\ InLadder(r, i) /\ InLadder(q, j)
  \/ r[1] = "in" /\ q[1] = "in" /\ <<r[2], q[2]>> \in ({4} \X {2, 3}) \cup ({2, 3} \X {4}) /\ InLadder(r, i) /\ InLadder(q, j)
  \/ {r[1], q[1]} = {"east", "west"} /\ Places(r)[i] = "S" /\ Places(q)[j] = "S"

(* Whether a train at place j of q keeps one at place i of r from its next place. *)
(* sharing: a train on the same line ahead. *)
Leader(r, i, q, j) == /\ r[1] = q[1] /\ (r[1] = "in" => Line(r[2]) = Line(q[2]))
                      /\ Rails(r, i+1) \cap Rails(q, j) # {}
(* crossingDistance: a train in the switches. Two that are both in them go on. *)
NewlyIn(r, i, q, j) == Meets(r, i+1, q, j) /\ ~Meets(r, i, q, j)
(* berthDistance: a train that will leave from the platform, *)
Leaves(r, i, q, j) == r[1] = "in" /\ q[1] = "out" /\ Track(r) = Track(q) /\ Places(r)[i] = "YL" /\ Places(q)[j] = "B"
(* and one that came to it over any switches. The next one waits before the last switches while it stands there, *)
(* and behind it on the way. Side by side, the one with the lower key goes first. *)
Bound(r, q) == r[1] = "in" /\ q[1] = "in" /\ Track(r) = Track(q)
Taken(r, i, q, j) == Bound(r, q) /\ ((<<Places(r)[i], Places(q)[j]>> = <<"Y1", "Y1">> /\ r[2] > q[2]) \/ <<Places(r)[i], Places(q)[j]>> \in
  {<<"Q1", "Y0">>, <<"Y0", "Y1">>, <<"Y0", "YL">>, <<"Y1", "YL">>, <<"Y1", "B">>, <<"YL", "B">>})
Claimed(r, i, q, j) == Bound(r, q) /\ Places(r)[i] = "Q1" /\ Places(q)[j] \in {"Y0", "Y1", "YL", "B"}
Near(r, i, q, j) ==
  \/ Leader(r, i, q, j)
  \/ Leaves(r, i, q, j)
  \/ Switches /\ NewlyIn(r, i, q, j)
  \/ Platforms /\ (Taken(r, i, q, j) \/ (Clears /\ Claimed(r, i, q, j)))

(* A train before the switches looks at its whole way through them. *)
Through(r, i) ==
  CASE r[1] = "in" /\ i = 2 -> 2..5
    [] r[1] = "out" /\ i = 1 -> 1..3
    [] r[1] \in {"east", "west"} /\ i = 2 -> 2..3
    [] OTHER -> {i}
Blocks(r, i, q, j) ==
  \/ Near(r, i, q, j)
  \/ Clears /\ \E m \in Through(r, i) : Near(r, m, q, j)

(* Whether a train at place j of q keeps a new one from starting at the platform of r. *)
BlocksStart(r, q, j) ==
  \/ Yard(q) /\ Track(q) = Track(r) /\ Places(q)[j] = "B"
  \/ Meets(r, 1, q, j)
  \/ Starts /\ q[1] = "in" /\ Track(q) = Track(r) /\ InLadder(q, j)

(* Where the model and the compiled file disagree. Two trains in one place are left out, as Apart forbids them. *)
Together(r, i, q, j) == Rails(r, i) \cap Rails(q, j) # {} \/ Meets(r, i, q, j)
Steps == UNION {{<<r, i>> : i \in 1..Last(r)-1} : r \in Routes}
Spots == UNION {{<<q, j>> : j \in 1..Last(q)} : q \in Routes}
Differences ==
  {<<"next place", x[1], Places(x[1])[x[2]], "other", y[1], Places(y[1])[y[2]], "model blocks", Blocks(x[1], x[2], y[1], y[2])>> :
    <<x, y>> \in {p \in Steps \X Spots : LET x == p[1] y == p[2] IN
      /\ Yard(x[1]) = Yard(y[1]) /\ ~Together(x[1], x[2], y[1], y[2])
      /\ Blocks(x[1], x[2], y[1], y[2]) # (<<x[1], x[2], y[1], y[2]>> \in CodeBlocks)}}
  \cup {<<"start", k, "other", y[1], Places(y[1])[y[2]], "model blocks", BlocksStart(<<"out", k>>, y[1], y[2])>> :
    <<k, y>> \in {p \in (1..3) \X Spots : LET k == p[1] y == p[2] IN
      Yard(y[1]) /\ BlocksStart(<<"out", k>>, y[1], y[2]) # (<<k, y[1], y[2]>> \in CodeStarts)}}
Conforms == Differences = {} \/ Assert(FALSE, <<"DIFFERENCES", Differences>>)

------------------------------------------------------------------------------
On(t) == at[t] > 0
Home(t) == IF kind[t][1] = "start" THEN <<"out", kind[t][2]>> ELSE kind[t]
Init == /\ kind \in [Trains -> Kinds]
        /\ route = [t \in Trains |-> Home(t)]
        /\ at = [t \in Trains |-> 0]

Others(t) == {u \in Trains \ {t} : On(u)}
Gone(t) == at[t] = 99

Come(t) == /\ at[t] = 0
           /\ IF kind[t][1] = "start"
              THEN \A u \in Trains \ {t} : at[u] \in 1..98 => ~BlocksStart(route[t], route[u], at[u])
              ELSE \A u \in Trains \ {t} : at[u] \in 1..98 => Rails(route[t], 1) \cap Rails(route[u], at[u]) = {}
           /\ at' = [at EXCEPT ![t] = 1]
           /\ UNCHANGED <<kind, route>>
Go(t) == /\ at[t] \in 1..Last(route[t])-1
         /\ \A u \in Trains \ {t} : at[u] \in 1..98 => ~Blocks(route[t], at[t], route[u], at[u])
         /\ at' = [at EXCEPT ![t] = @+1]
         /\ UNCHANGED <<kind, route>>
Turn(t) == /\ route[t][1] = "in" /\ at[t] = Last(route[t])
           /\ route' = [route EXCEPT ![t] = <<"out", Track(@)>>]
           /\ at' = [at EXCEPT ![t] = 1]
           /\ UNCHANGED kind
Leave(t) == /\ route[t][1] # "in" /\ at[t] = Last(route[t])
            /\ at' = [at EXCEPT ![t] = IF Again THEN 0 ELSE 99]
            /\ route' = [route EXCEPT ![t] = Home(t)]
            /\ UNCHANGED kind
Move(t) == Come(t) \/ Go(t) \/ Turn(t) \/ Leave(t)
Finished == (\A t \in Trains : Gone(t)) /\ UNCHANGED vars
Next == Finished \/ \E t \in Trains : Move(t)
Spec == Init /\ [][Next]_vars /\ \A t \in Trains : SF_vars(Move(t))

(* No two trains are in the same place. *)
Apart == \A t, u \in Trains : t # u /\ at[t] \in 1..98 /\ at[u] \in 1..98 =>
  /\ Rails(route[t], at[t]) \cap Rails(route[u], at[u]) = {}
  /\ ~Meets(route[t], at[t], route[u], at[u])
(* Trains only go forward, so without a circle of waits each one gets to the end. *)
AllLeave == \A t \in Trains : <>Gone(t)
(* Nobody waits for ever while others keep passing. *)
NobodyWaits == \A t \in Trains : []<>(at[t] = Last(route[t]) /\ route[t][1] # "in")
Alike == Permutations(Trains)
==============================================================================
