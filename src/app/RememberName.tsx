'use client'

import { useEffect } from 'react'
import { RECENT_NAMES_KEY, addName, parseNames } from '@/lib/recentNames'

/** On signed-in pages: adds this name to the sign-in page's "Signed in here before" (so only names that got in). */
export default function RememberName({ name }: { name: string }) {
  useEffect(() => {
    try {
      localStorage.setItem(RECENT_NAMES_KEY, JSON.stringify(addName(parseNames(localStorage.getItem(RECENT_NAMES_KEY)), name)))
    } catch {} // storage blocked (some private modes): the sign-in page just shows no names
  }, [name])
  return null
}
