// Both Supabase values are public by design. Never put a "secret" or "service_role" key here.
window.BOOK={
 name:'Chris Construction',
 // Shown publicly at the bottom of the client page.
 email:'chrisatienza31@gmail.com',
 url:'https://jgrsiwqmlgnqwqsyheax.supabase.co',
 key:'sb_publishable_4__KMgmOch4xHjHetIOhgg_1YhyZez-',
 // Working hours on a 24-hour clock: 9 am to 3 pm.
 day:[9,15],
 // Suggested hours for each task, filled in for clients. They can change them. Unlisted tasks use 2.
 hours:{
  carpentry:{Framing:6,Doors:2,Windows:3,'Trim and baseboards':4,Cabinets:6,Shelving:2,'Decks and stairs':6,Drywall:5},
  masonry:{Brickwork:6,'Block walls':6,Stonework:6,'Concrete slab':6,'Chimney repair':4,Repointing:4,'Patio and walkway':6,'Retaining wall':6},
  plumbing:{'Leak repair':1.5,'Taps and sinks':1.5,Toilets:2,'Shower and bath':5,'Water heater':3,Drains:1.5,'Pipe work':4,'Appliance hookup':1},
  electrical:{Outlets:1,'Switches and dimmers':1,'Light fixtures':1.5,'Ceiling fan':2,'Panel upgrade':6,'New wiring':6,'EV charger':4,'Smoke detectors':1}
 }
};
