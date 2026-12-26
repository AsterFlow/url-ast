/** Addresses as real applications write them, no two alike. Braces mark the parts that change. */
const ROUTES = `
/shop/{shoes}?{size=42}&{color=black}
/cart/{8f31c}/items/{3}
/checkout/{payment}?{step=2}
/products/{4417}/reviews?{stars=5}
/orders/{BR-20931}/tracking
/categories/{kitchen}?{sort=price}
/wishlist/{ana}#{shared}
/coupons/{SUMMER25}/validate
/returns/{7720}/label.pdf
/brands/{nordic}?{instock=true}
/users/{42}/settings#{privacy}
/profile/{marina.lopes}
/teams/{design}/members?{role=admin}
/invites/{q7Xz2}/accept
/login?{next=%2Fdashboard}
/reset-password/{e91ab0}
/oauth/callback?{code=4f9a}&{state=xyz}
/sessions/{current}/revoke
/accounts/{1024}/api-keys
/organizations/{acme}/billing
/blog/{2026}/{12}/{typed-urls}
/posts/{hello-world}#{comments}
/authors/{clarice}/feed.xml
/tags/{typescript}?{page=3}
/drafts/{19}/preview?{token=a8d}
/newsletter/{88}/unsubscribe
/docs/{guide}/{install}#{linux}
/changelog/{v6.0.0}
/search?{q=wireless+mouse}&{page=2}
/help/{refunds}?{lang=pt-BR}
/repos/{url-ast}/issues/{118}
/repos/{engine}/pulls?{state=open}
/commits/{6b55055}/diff
/branches/{main}/protection
/releases/{latest}/download
/pipelines/{5521}/jobs/{lint}
/deployments/{prod}/rollback
/packages/{vite}/versions
/gists/{c0ffee}/raw
/webhooks/{31}/deliveries?{failed=true}
/api/v1/customers/{cus_9Kd}
/api/v2/invoices?{status=paid}
/api/v1/charges/{ch_77}/refund
/api/v3/events?{after=1700}&{limit=50}
/api/v1/subscriptions/{sub_4}
/api/health?{verbose=true}
/graphql?{operation=GetViewer}
/rpc/{inventory.reserve}
/internal/metrics?{window=5m}
/status/{eu-west}/incidents
/movies/{metropolis}/trailer
/series/{12}/seasons/{3}/episodes/{7}
/watch?{v=dQ3x}&{t=95}
/playlists/{road-trip}/tracks
/artists/{elis}/albums?{year=1974}
/podcasts/{301}/episodes/{44}
/live/{channel-9}?{quality=1080}
/lyrics/{construcao}#{chorus}
/genres/{jazz}/top?{country=BR}
/radio/{late-night}/stream.m3u8
/hotels/{lisbon}?{guests=2}&{nights=4}
/flights/{GRU}/{LIS}?{date=2027-01-09}
/bookings/{K7P2QX}/seats/{14C}
/maps/@{-23.55},{-46.63}?{zoom=12}
/places/{central-station}/photos
/routes/{bike}?{from=home}&{to=work}
/weather/{oslo}/hourly?{unit=celsius}
/trains/{ICE-598}/platform
/rentals/{beach-house}/calendar
/trips/{2209}/expenses?{currency=EUR}
/courses/{algebra}/lessons/{9}
/exams/{final}/results?{class=3B}
/students/{70115}/attendance
/library/books/{978-0132350884}
/quizzes/{capitals}/attempt/{2}
/certificates/{ab12}/verify
/recipes/{pao-de-queijo}?{servings=6}
/restaurants/{317}/menu#{desserts}
/delivery/{9001}/courier
/tables/{12}/reserve?{time=20:30}
/patients/{5583}/exams/{blood}
/appointments?{doctor=214}&{day=friday}
/pharmacy/{ibuprofen}/leaflet.pdf
/workouts/{legs}/history?{weeks=8}
/transfers/{TX-448}/receipt
/statements/{2026-11}.csv
/cards/{4242}/freeze
/stocks/{PETR4}/chart?{range=1y}
/exchange/{USD}/{BRL}?{amount=100}
/loans/{home}/simulate?{years=30}
/files/{reports}/{2026}/{january.pdf}
/folders/{taxes}/share?{expires=7d}
/images/{logo}/{640x480}.webp
/uploads/{b71e}/parts/{5}
/backups/{nightly}/restore
/download/{setup}?{os=linux}&{arch=arm64}
/chat/{general}/messages?{before=8812}
/threads/{204}#{reply-16}
/inbox/{starred}?{unread=true}
/calls/{standup}/join
/calendar/{2027}/{february}?{view=week}
/events/{js-conf}/tickets/{vip}
/notifications?{type=mention}
/polls/{lunch}/vote/{sushi}
/boards/{roadmap}/cards/{66}
/projects/{apollo}/tasks?{done=false}
/sprints/{31}/burndown
/forms/{survey-8}/responses.json
/tickets/{ZD-1290}/assign/{joao}
/customers/{ines}/notes#{last}
/dashboards/{sales}?{period=q4}
/reports/{churn}/export?{format=xlsx}
/logs/{checkout-api}?{level=error}
/alerts/{cpu-high}/mute?{for=1h}
/servers/{db-02}/restart
/regions/{sa-east-1}/buckets
/domains/{example.com}/dns
/games/{chess}/matches/{58210}
/leaderboard/{weekly}?{top=100}
/players/{kaori}/achievements
/tournaments/{winter-cup}/bracket
/jobs/{frontend}?{remote=true}&{level=senior}
/companies/{aurora}/reviews#{salary}
/candidates/{612}/resume.pdf
/properties/{apt-1802}/tour
/listings/{sao-paulo}?{rooms=3}&{pets=yes}
/cars/{hatch}/compare?{ids=8,15}
/auctions/{lot-53}/bids
/museums/{masp}/exhibitions/{2027}
/sensors/{greenhouse-4}/humidity
/devices/{thermostat}/schedule/{night}
/parcels/{LX200}/signature
/elections/{2026}/results/{ceara}
/species/{jaguar}/sightings?{month=may}
/legal/{terms}?{version=12}
/sitemap-{news}.xml
/embed/{player}?{autoplay=false}
/feedback/{nps}?{score=9}
`.trim().split('\n')

const TINTS = ['#ff935f', '#ffd36e', '#86c5ff', '#ff9ec4', '#cbb9ff']
const FIXED = '#978d83'

export interface Glyph { letter: string, color: string, slot: number }

/** Writes every address once, in circles of `slots` letters with even gaps. */
export function circles(slots: number): Glyph[][] {
	const lengths = ROUTES.map((route) => route.replace(/[{}]/g, '').length)
	const rows: number[][] = []
	let used = Infinity
	ROUTES.forEach((_, index) => {
		if (used + lengths[index]! + 3 > slots) { rows.push([]); used = 0 }
		rows.at(-1)!.push(index)
		used += lengths[index]! + 3
	})
	return rows.map((row, line) => {
		const gap = (slots - row.reduce((sum, index) => sum + lengths[index]!, 0)) / row.length
		const glyphs: Glyph[] = []
		let slot = line * 37
		for (const index of row) {
			let tint = index
			for (const [piece] of ROUTES[index]!.matchAll(/\{[^}]*\}|[^{]+/g)) {
				const color = piece.startsWith('{') ? TINTS[tint++ % TINTS.length]! : FIXED
				for (const letter of piece.replace(/[{}]/g, '')) glyphs.push({ letter, color, slot: slot++ })
			}
			slot += gap
		}
		return glyphs
	})
}
