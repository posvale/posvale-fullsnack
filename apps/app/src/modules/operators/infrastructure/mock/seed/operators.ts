import {
  HOUSE_OPERATOR_ID,
  type Operator,
} from "../../../domain/model/operator";

/**
 * The seeded operator roster for UI-first mode — enough sellers to fill the
 * FrontRest-style login grid and exercise every path: two supervisors (Ana, and
 * the synthetic Casa/house stamped when `require_operator` is OFF), plain
 * operators, and **two sellers with no password** (Cris, Eva) whose grid tiles
 * log in directly. PINs are verbatim in the mock; the real backend hashes them.
 */
export const seedOperators: Operator[] = [
  { id: "op_ana", venueId: "v_lluna", name: "Ana", pin: "1234", active: true, level: "supervisor" },
  { id: "op_beto", venueId: "v_lluna", name: "Beto", pin: "5678", active: true, level: "operator" },
  { id: "op_cris", venueId: "v_lluna", name: "Cris", pin: "", active: true, level: "operator" },
  { id: "op_dani", venueId: "v_lluna", name: "Dani", pin: "4321", active: true, level: "operator" },
  { id: "op_eva", venueId: "v_lluna", name: "Eva", pin: "", active: true, level: "operator" },
  { id: HOUSE_OPERATOR_ID, venueId: "v_lluna", name: "Casa", pin: "0000", active: true, level: "supervisor" },
];
