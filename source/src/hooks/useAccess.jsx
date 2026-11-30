import { createContext, useContext } from 'react'

// status: 'loading' | 'owner' | 'viewer' | 'none'
export const AccessContext = createContext({ status: 'loading', canEdit: false, isOwner: false })

export function useAccess() {
  return useContext(AccessContext)
}
