/** Build-time rollback switch; requirement 17 records are retained when disabled. */
export const CONCEPT_17_ENABLED = import.meta.env.VITE_CONCEPT_17_ENABLED !== 'false'
