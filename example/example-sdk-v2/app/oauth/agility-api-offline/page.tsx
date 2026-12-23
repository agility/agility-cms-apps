'use client'

import { useEffect, useState } from "react"

import { allowedRedirectUri, newState, rememberRedirect, takeRedirect } from "@/lib/oauth-redirect"

const NOT_FROM_AGILITY = "This page can only be opened from the app's settings in Agility CMS."
const NOT_STARTED_HERE = "This sign-in was not started from this window. Close it and connect again from Agility CMS."
const FAILED = "Could not connect. Close this window and try again."

/**
 * The "Agility API Offline Access" connection (see public/.well-known/agility-app.json).
 *
 * Agility opens this page in a popup with ?redirect_uri=<its own return page>.
 * The page sends the user to the Agility sign-in, which sends them back here
 * with a code. The token for that code then goes to the return page in the URL
 * fragment.
 *
 * That token is the user's access, so where it goes is never taken on trust:
 * the return address is checked against lib/oauth-redirect before the flow
 * starts and again when it comes back, and the OAuth `state` is a random value
 * kept in this tab, so a flow started anywhere else is refused.
 */
export default function AgilityAPI() {
	const [error, setError] = useState<string | null>(null)

	useEffect(() => {
		let active = true
		const urlParams = new URLSearchParams(window.location.search)
		const code = urlParams.get("code")

		// Back from the Agility sign-in.
		if (code || urlParams.get("error")) {
			const redirectUri = takeRedirect(urlParams.get("state"))
			if (!redirectUri) return setError(NOT_STARTED_HERE)
			if (!code) return setError(FAILED)

			const formData = new FormData()
			formData.append("code", code)

			fetch("https://mgmt.aglty.io/oauth/token", {
				method: "post",
				body: formData
			})
				.then(async (res) => {
					const token = await res.text()
					if (!active) return
					if (!res.ok) return setError(FAILED)

					//kick back to the redirect uri with the token in the hash...
					window.location.href = `${redirectUri}#${encodeURIComponent(token)}`
				})
				.catch(() => {
					if (active) setError(FAILED)
				})

			return () => {
				active = false
			}
		}

		// Opened by Agility: start the flow.
		const redirectUri = allowedRedirectUri(urlParams.get("redirect_uri"))
		if (!redirectUri) return setError(NOT_FROM_AGILITY)

		const state = newState()
		rememberRedirect(state, redirectUri)

		// The sign-in returns to this page, without its query string.
		const thisPage = `${window.location.origin}${window.location.pathname}`
		window.location.href =
			`https://mgmt.aglty.io/oauth/authorize?response_type=code` +
			`&redirect_uri=${encodeURIComponent(thisPage)}` +
			`&scope=offline_access&state=${encodeURIComponent(state)}`
	}, [])

	return (
		<main className="m-10">
			<h1 className="text-3xl font-bold">Connecting to Agility</h1>
			{error && <p className="mt-4">{error}</p>}
		</main>
	)
}
