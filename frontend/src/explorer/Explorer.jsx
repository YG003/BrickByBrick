import { useEffect } from 'react'
import { start } from './ui.js'
import './explorer.css'

// React draws the page once. After that ui.js owns it: the 3D view redraws up to 60 times a second,
// so the panel, timeline and labels are updated directly instead of through React state.
let started = false

export default function Explorer() {
  useEffect(() => {
    if (started) return // StrictMode runs effects twice in development
    started = true
    start()
  }, [])

  return (
    <>
      <canvas
        id="view"
        tabIndex="0"
        role="img"
        aria-label="Interactive 3D model of London home prices. Drag to turn, scroll to zoom, click a column to open its borough. Arrow keys turn, plus and minus zoom."
      ></canvas>
      <div id="labels"></div>
      <div id="tip" hidden></div>

      <header id="top">
        <h1 id="brand">BrickByBrick</h1>
        <div id="find">
          <svg
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <circle cx="7.5" cy="7.5" r="5.5" />
            <path d="M12 12l5 5" />
          </svg>
          <input
            id="q"
            type="text"
            role="combobox"
            aria-expanded="false"
            aria-controls="hits"
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck="false"
            placeholder="Postcode or area"
            aria-label="Find a postcode, borough or neighbourhood"
          />
          <ul id="hits" role="listbox" hidden></ul>
        </div>
        <div id="opts">
          <div className="seg" id="types" role="group" aria-label="Home type">
            <button aria-pressed="true" data-t="0">
              All homes
            </button>
            <button aria-pressed="false" data-t="1">
              Flats
            </button>
            <button aria-pressed="false" data-t="2">
              Terraced
            </button>
            <button aria-pressed="false" data-t="3">
              Semis
            </button>
            <button aria-pressed="false" data-t="4">
              Detached
            </button>
          </div>
          <div className="seg" id="light" role="group" aria-label="Time of day">
            <button aria-pressed="true" data-l="0">
              Day
            </button>
            <button aria-pressed="false" data-l="0.5">
              Dusk
            </button>
            <button aria-pressed="false" data-l="1">
              Night
            </button>
          </div>
        </div>
      </header>
      <section id="side">
        <p className="long">Every column is a patch of London, about two thirds of a square kilometre.</p>
        <p className="key">Each course of bricks is £50,000 of the typical sale price.</p>
        <button className="go" id="tour">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
            <path d="M4 2l12 7-12 7z" />
          </svg>
          Play the story
        </button>
        <div id="scale">
          <div></div>
          <span>
            <b>£100k</b>
            <b>£450k</b>
            <b>£2.5m</b>
          </span>
        </div>
        <p className="few">Flat patches had fewer than 10 sales that year.</p>
      </section>
      <button id="back" hidden>
        <svg
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M11 3L5 9l6 6" />
        </svg>
        <span>All London</span>
      </button>
      <div id="hint" hidden></div>

      <aside id="panel" aria-live="polite"></aside>

      <button id="info">About the data</button>
      <section id="dock" aria-label="Timeline">
        <button id="play" aria-label="Play 1995 to 2025">
          <svg width="22" height="22" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
            <path d="M4 2l12 7-12 7z" />
          </svg>
        </button>
        <div id="now">
          <div id="yr">2025</div>
          <div>
            <b id="med">£525,000</b>
            <span id="cnt">72,654 sales in London</span>
            <span id="chg"></span>
          </div>
        </div>
        <div id="bars">
          <canvas id="bc"></canvas>
          <input id="t" type="range" min="1995" max="2025" step="1" defaultValue="2025" aria-label="Year" />
        </div>
      </section>
      <section id="story" hidden aria-live="polite">
        <h2></h2>
        <p></p>
        <div>
          <button id="prev">Back</button>
          <button id="next">Next</button>
          <span id="dots"></span>
          <button id="quit">Close</button>
        </div>
      </section>
      <dialog id="about">
        <h2>About the data</h2>
        <p>
          Prices are median sale prices from 3.7 million Land Registry records for the 33 London boroughs,
          1995 to 2025. They are not adjusted for inflation, and a median can move because different homes
          sold, not only because prices changed.
        </p>
        <p>
          Sales are placed by postcode; 99.8% could be matched to a location. An area needs at least 10 sales
          in a year to get a column.
        </p>
        <p>
          In the street views, a building takes the colour of the five-year median at its nearest postcode.
          That is not a valuation of the building. White buildings have no matched home sales. A building
          rises in the year its postcode first recorded several new-build sales. All other buildings are drawn
          as they stand today, in every year, so some offices appear earlier than they should. Low buildings
          with no recorded height are drawn at a typical two to three storeys, and trees are placed at random
          inside real parks.
        </p>
        <p>
          Contains HM Land Registry data © Crown copyright and database right 2021. This data is licensed
          under the Open Government Licence v3.0. Contains OS data © Crown copyright and database right 2026.
          Contains Royal Mail data © Royal Mail copyright and database right 2026. Buildings, water, parks and
          roads © OpenStreetMap contributors, via OpenFreeMap and OpenMapTiles.
        </p>
        <p>
          The original chart dashboard is still here: <a href="?view=dashboard">open it</a> (it needs the API
          running).
        </p>
        <button id="ok">Close</button>
      </dialog>
      <div id="load">
        <strong>BrickByBrick</strong>
        <div id="wall" aria-hidden="true"></div>
        <span id="lt" role="status">
          Laying London
        </span>
      </div>
    </>
  )
}
