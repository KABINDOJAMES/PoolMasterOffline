export function getBallGroup(id) {
  if (id >= 1 && id <= 7) return 'SOLIDS';
  if (id >= 9 && id <= 15) return 'STRIPES';
  if (id === 8) return 'EIGHT';
  return 'CUE';
}

export function getRemainingCount(balls, group) {
  if (!group || group === 'CUE') return 0;
  return balls.filter((b) => !b.pocketed && getBallGroup(b.id) === group).length;
}

export function evaluate8BallTurn({
  balls,
  currentTurn,
  groups,
  isBreak,
  turnEvents,
}) {
  const opponent = currentTurn === 'P1' ? 'P2' : 'P1';
  const { firstHitId, pocketedIds, railHit } = turnEvents;

  const scratched = pocketedIds.includes(0);
  const pocketed8 = pocketedIds.includes(8);
  const pocketedSolids = pocketedIds.filter((id) => getBallGroup(id) === 'SOLIDS');
  const pocketedStripes = pocketedIds.filter((id) => getBallGroup(id) === 'STRIPES');
  const pocketedObjects = [...pocketedSolids, ...pocketedStripes];

  const nextGroups = { ...groups };
  const myGroup = nextGroups[currentTurn];

  // 1. BREAK SHOT RULES
  if (isBreak) {
    if (pocketed8) {
      if (scratched) {
        return {
          status: 'GAME_OVER',
          winner: opponent,
          reason: 'Scratched while pocketing the 8-ball on the break!',
          groups: nextGroups,
        };
      }
      return {
        status: 'GAME_OVER',
        winner: currentTurn,
        reason: '8-Ball Pocketed on the Break! Instant Win!',
        groups: nextGroups,
      };
    }

    if (scratched) {
      return {
        status: 'CONTINUE',
        nextTurn: opponent,
        ballInHand: true,
        groups: nextGroups,
        banner: 'Scratch on break! Opponent gets Ball in Hand.',
      };
    }

    // Table remains open after break; keep turn if any object ball was potted
    if (pocketedObjects.length > 0) {
      return {
        status: 'CONTINUE',
        nextTurn: currentTurn,
        ballInHand: false,
        groups: nextGroups,
        banner: 'Ball potted on break! Table is still open — shoot again.',
      };
    }

    return {
      status: 'CONTINUE',
      nextTurn: opponent,
      ballInHand: false,
      groups: nextGroups,
      banner: null,
    };
  }

  // 2. OPEN TABLE (GROUPS NOT YET ASSIGNED)
  if (!myGroup) {
    if (pocketed8) {
      return {
        status: 'GAME_OVER',
        winner: opponent,
        reason: 'Pocketed the 8-ball before groups were assigned!',
        groups: nextGroups,
      };
    }

    const illegalHit = firstHitId === null || firstHitId === 8;
    const noAction = pocketedObjects.length === 0 && !railHit;

    if (scratched || illegalHit || noAction) {
      return {
        status: 'CONTINUE',
        nextTurn: opponent,
        ballInHand: true,
        groups: nextGroups,
        banner: scratched
          ? 'Scratch! Ball in Hand to opponent.'
          : 'Foul on open table! Ball in Hand to opponent.',
      };
    }

    if (pocketedObjects.length > 0) {
      // Assign group based on first legally pocketed object ball
      const firstPottedGroup = getBallGroup(pocketedObjects[0]);
      const assignedMine = firstPottedGroup === 'STRIPES' ? 'STRIPES' : 'SOLIDS';
      const assignedOpp = assignedMine === 'SOLIDS' ? 'STRIPES' : 'SOLIDS';

      nextGroups[currentTurn] = assignedMine;
      nextGroups[opponent] = assignedOpp;

      const myRemainingNow = getRemainingCount(balls, assignedMine);
      return {
        status: 'CONTINUE',
        nextTurn: currentTurn,
        ballInHand: false,
        groups: nextGroups,
        banner:
          myRemainingNow === 0
            ? `You are ${assignedMine}! All potted — shoot the 8-ball!`
            : `You are ${assignedMine}! Shoot again.`,
      };
    }

    return {
      status: 'CONTINUE',
      nextTurn: opponent,
      ballInHand: false,
      groups: nextGroups,
      banner: null,
    };
  }

  // 3. ASSIGNED GROUP (SOLIDS OR STRIPES)
  const pocketedMyBalls = myGroup === 'SOLIDS' ? pocketedSolids : pocketedStripes;
  const myRemainingAfter = getRemainingCount(balls, myGroup);
  // Count how many of the shooter's balls were on the table BEFORE this shot
  const myRemainingBefore = myRemainingAfter + pocketedMyBalls.length;

  // Case A: Shooter was shooting for the 8-ball (group was already cleared before this shot)
  if (myRemainingBefore === 0) {
    if (pocketed8) {
      if (scratched || firstHitId !== 8) {
        return {
          status: 'GAME_OVER',
          winner: opponent,
          reason: scratched
            ? 'Scratched while pocketing the 8-ball!'
            : 'Hit wrong ball before pocketing the 8-ball!',
          groups: nextGroups,
        };
      }
      return {
        status: 'GAME_OVER',
        winner: currentTurn,
        reason: '8-Ball Pocketed! Clean Victory!',
        groups: nextGroups,
      };
    }

    const fouledOn8 =
      scratched || firstHitId !== 8 || (pocketedObjects.length === 0 && !railHit);

    if (fouledOn8) {
      return {
        status: 'CONTINUE',
        nextTurn: opponent,
        ballInHand: true,
        groups: nextGroups,
        banner: scratched
          ? 'Scratch on 8-ball! Ball in Hand to opponent.'
          : 'Foul on 8-ball! Ball in Hand to opponent.',
      };
    }

    return {
      status: 'CONTINUE',
      nextTurn: opponent,
      ballInHand: false,
      groups: nextGroups,
      banner: null,
    };
  }

  // Case B: Shooter still had at least 1 ball of their group before this shot
  if (pocketed8) {
    return {
      status: 'GAME_OVER',
      winner: opponent,
      reason: 'Pocketed the 8-ball early!',
      groups: nextGroups,
    };
  }

  const firstHitGroup = firstHitId !== null ? getBallGroup(firstHitId) : null;
  const fouled =
    scratched ||
    firstHitGroup !== myGroup ||
    (pocketedObjects.length === 0 && !railHit);

  if (fouled) {
    return {
      status: 'CONTINUE',
      nextTurn: opponent,
      ballInHand: true,
      groups: nextGroups,
      banner: scratched
        ? 'Scratch! Ball in Hand to opponent.'
        : 'Foul! Ball in Hand to opponent.',
    };
  }

  // Shooter legally potted at least one of their own balls (including their final ball!)
  if (pocketedMyBalls.length > 0) {
    return {
      status: 'CONTINUE',
      nextTurn: currentTurn,
      ballInHand: false,
      groups: nextGroups,
      banner:
        myRemainingAfter === 0
          ? 'All your balls potted! Shoot the 8-ball to win!'
          : 'Nice shot! Shoot again.',
    };
  }

  return {
    status: 'CONTINUE',
    nextTurn: opponent,
    ballInHand: false,
    groups: nextGroups,
    banner: null,
  };
}