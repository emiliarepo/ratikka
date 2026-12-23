import {button} from './art.js'

export interface HeadOptions {
  /** A short line above the title, such as the line and the time. */
  over?:string
  /** Back goes one step up. Without it the page has only Close, which returns to the trip or the title. */
  back?:boolean
  /** More controls after Close, such as the search of the trip page. */
  extra?:string
}

/** The same head on every page. The caller escapes the texts. */
export const head=(title:string,{over='',back=false,extra=''}:HeadOptions={})=>
  `<header>${back?button('back','Back','back'):''}<div>${over?'<p class="over">'+over+'</p>':''}
    <h2 tabindex="-1" id="heading">${title}</h2></div>${button('close','Close','close')}${extra}</header>`
