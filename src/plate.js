// A player's name, avatar, title and banner as HTML, for pages the server draws. static/js/common.js has the same thing for the browser.
const { escapeXML } = require('ejs');
const { publicLook } = require('./cosmetics');

module.exports = function plate(person, { compact = false } = {}) {
    const look = publicLook(person.look);
    const attr = (name, value) => (value ? ` data-${name}="${escapeXML(value)}"` : '');
    const title = !compact && look.titleText ? `<small class="ptitle">${escapeXML(look.titleText)}</small>` : '';
    return `<span class="plate${compact ? ' compact' : ''}"${attr('banner', !compact && look.banner)}>`
        + `<img class="avatar" src="/avatar/${Number(person.id)}" alt=""${attr('frame', look.frame)}>`
        + `<span class="who"><b class="pname"${attr('font', look.font)}${attr('color', look.color)}>${escapeXML(person.name)}</b>${title}</span></span>`;
};
