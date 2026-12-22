/** Build-time rollback switch; requirement 18 history and messages remain stored when disabled. */
export const CONCEPT_18_ENABLED = import.meta.env.VITE_CONCEPT_18_ENABLED !== 'false'
