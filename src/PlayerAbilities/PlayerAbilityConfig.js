const PlayerAbilityConfig = {
  runSpeed: 380,

  jumpPower: -680,
  doubleJumpPower: -640,
  jumpBurstMultiplier: 1.5, // FullPort: faster ascent, same stepped jump height.
  maxJumps: 2,
  maxFallSpeed: 820,

  ladderClimbSpeed: 560,

  dashDistanceX: 320,
  dashDistanceY: 280,
  downDashDistance: 300,
  dashDuration: 95,
  dashImmediateRatio: 0.34,
  dashMinimumMoveDistance: 56,

  dashDoubleTapWindow: 280,
  dashCooldownHorizontal: 850,
  dashCooldownUp: 1100,
  dashCooldownDown: 750,

  blinkCooldown: 6500,
  blinkFlashColor: 0x7df9ff,

  blessingTreeCooldown: 700,
  blessingTreeDuration: 6500,
  blessingTreeMaxHp: 3,
  blessingTreeMaxActive: 3,
  blessingSwipeMinDistance: 28,
  blessingTreeScale: 3.0,
  blessingTreeVerticalSlideTiles: 10,

  blessingTreeMaxCharges: 3,
  blessingTreeUiAnchorX: "right",
  blessingTreeUiX: 64,
  blessingTreeUiY: 64
};

export default PlayerAbilityConfig;
