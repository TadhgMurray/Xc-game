// Courses the game puts up beside the players' own (ui/community.js, server/courses.mjs), so there is always something to race. Each is a doc as the
// creator makes them (game/ownCourse.js), or a code of one (game/ownCode.js). The id is for good: likes and counts are kept under it. Times go by the
// line itself, so a course drawn again starts with none.

/** @typedef {{ id: string, maker: string, code?: string, doc?: Partial<import('../game/ownCourse.js').OwnDoc> }} Starter */
/** @type {Starter[]} */
export const STARTERS = [
  { id: 'river-bend', maker: 'Harrier', code: 'BFKTS7MrkQITK3MgSuTixJxAJiKHLwcgm22KQUSih8jLxAwGYqXuDV7QwhlWL_wvf3whGPENIJg6YgEJR8UEXGHAbk9JYoQ0mc2S0m5ARonwsUSos7SmjAxUei45T8l0rVulE9VagcmWyj06WQlApYolAqXYeklZkjQ5dg-07fI-UncG_gkebCcubLCUtc7CI9Z3EUxbrC0iYo_45bLBQyYasY7WKwQ3X8vc5YEu0_UKK0bVsJ4vUUKoiTwJkmLgswpMqs0eMcq4dLaq0jY88gdY-8MkY67IcYM8wmIjbMsGBDKe5XpuGbLDKB5DvFnRzjA6V1RnHkvdleZavSdZiKmPQqEZEF5yGkJu9SgyhkXSSmwbOJ7PEFL5kY21xZyjBulgI-1OycThyJjcUGHj2ywuvmkzNzJ5kaKnKdKTid8XPBD5sucEvo0wBHSIwK2Na5vGNnAmNnAY8ZCY8ZBbRjIBm9' },
  { id: 'chapel-hill', maker: 'Harrier', code: 'BGIbQwuDK2ECG2NLaxIbI77EXcA8gdOQ9LCfzZ4BXKKOAuM0uBIWis0LpNwo1flBYCI1Z5T9nXrr_dM0nxZi4jlzvgfLWMOPUOdu-SIWOySgXPYUIbvPT2cwHS4dPqTyew4UoRwUnSNwwmiMwhmoSwanMSmGkISmzkqVm9lKPmlkGUSQMAVyJLyQSkMgVx_L0XOwpuMunpuLuMpKNOop8SkSo4VN_fQlJXiRFVrQUI1iCr5ksOBfo2JSS5VQtMeq05QirVhM_gQ2NQj51ILZTWktVaWVmKHgSpRU6R1_P-TQkJlyfnkMdeCpR5SA29peXWk5YiOn8rZhI1h4DD4ACjtoY1KUFAB7grW3NjjaODrwnuvJXuvJfG_ZfG_aET70FuX' },
  { id: 'long-ridge', maker: 'Harrier', code: 'BFJje3M5ApNLIzspgoORxvoAG2Kaoz6Wqx4twUlz7wJf5NIg_2YtCr-KRBcMHWwwkk7IZgD3wkAOZ-EYzalmzJpkho3o-PKv3pLz9cPCKEyjN2FGuNQIn48okY8s7nY_4rj6_otmPDAokDCAklpGA1ivE0qlBD8jiHHcuk7F0tiLIsvjbK4ygjLU1ixK4hgVMI2h3L82KykcoMojY1Leg8tNojEoMGgssNchQwMge8uOEcsjMgfYkO-bE7NkcMnP2bY1rkd8muaeUtuWb4xuYbgwpeloYqKlQWrukYkqckolYc_4-Y7EJCY7E5AYFCUuIjZNQN-1WASjXxoAkyxB1lFIYR4PWbSOkSU5vCiWlpIJfz0PAW8YqZbejBMKb3MiHkfTmK5X8UmGSy4nseUfFN9SSleRIWCVtlMhzUnSXBGtm8m1KFyfJQpuZso9RMASbm8J6QhBIlI02NRSU4cSU4dODnxODn1JtqAEZ0' },
];
