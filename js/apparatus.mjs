const nextSibling = (node) => {
    let start = node;
    while(start) {
        const sib = start.nextSibling;
        if(sib) return sib;
        else start = start.parentElement; 
    }
    return null;
};
/*
const nextTextNode = (start) => {
    let next = nextSibling(start);
    while(next) {
        if(next.nodeType === 3) return next;
        else next = next.firstChild || nextSibling(next);
    }
    return null;
};

const prevSibling = (node) => {
    let start = node;
    while(start) {
        const sib = start.previousSibling;
        if(sib) return sib;
        else start = start.parentElement; 
    }
    return null;
};

const prevTextNode = (start) => {
    let prev = prevSibling(start);
    while(prev) {
        if(prev.nodeType === 3) return prev;
        else prev = prev.lastChild || prevSibling(prev);
    }
    return null;
};
*/
const countpos = (str, pos) => {
    if(pos === 0) {
        return str[0].match(/[\u00AD\s]/) ? 1 : 0;
    }
    let realn = 0;
    for(let n=0;n<str.length;n++) {
        if(realn === pos) {
            if(str[n].match(/[\u00AD\s]/))
                return n+1;
            else 
                return n;
        }
        if(str[n].match(/[\u00AD\s]/) === null)
           realn = realn + 1;
    }
    return str.length;
};

const findEls = (range) => {
    const container = range.cloneContents();
    if(container.firstElementChild) return true;
    return false;
};

const getIgnoreTags = par => {
    const ignorediv = par.querySelector('.ignoredtags');
    if(!ignorediv) return new Set();
    return new Set(
        [...ignorediv.querySelectorAll('.tagselector')].map(el => el.textContent)
    );
};

const delayedScrollIntoView = (target,listentarget,scrolltimeout) => {
    clearTimeout(scrolltimeout);
    scrolltimeout = setTimeout(() => {
        target.scrollIntoView({behavior: 'smooth', block: 'nearest', container: 'nearest'});
    },500);
    listentarget.addEventListener('mouseleave',() => clearTimeout(scrolltimeout),{once: true});
};

const highlight = {
    inline(appviewer,targ) {
        const par = targ.closest('div.text-block');
        if(!par) return;
        if(par.classList.contains('nolemmata')) return;
        // TODO: deprecate lem-anchor
        const leftsel = targ.closest('.lem-anchor') ?
            '.lem-anchor' :
                '.lem-inline:not(.lem-following, .lem-anchor)';
        const rightsel = targ.closest('.lem-anchor') ? 
            '.lem-anchor' :
            ':scope > .app > .lem .rdg-text';

        if(targ.dataset.hasOwnProperty('lemmaId')) {
            const lemmaId = targ.dataset.lemmaId;
            const others = [...par.querySelectorAll(`.lem-inline[data-lemma-id="${lemmaId}"]`)];
            for(const other of others)
                other.classList.add('highlit');
            if(targ.classList.contains('lem-following'))
                targ = others[0];
        }
        const allleft = [...par.querySelectorAll(leftsel)];
        const pos = allleft.indexOf(targ);
        const right = par.parentElement.querySelector('.apparatus-block');
        const allright = right.querySelectorAll(rightsel);
        const el = allright[pos];
        el.classList.add('highlit');
        delayedScrollIntoView(el,targ,appviewer.state.scrollTimeout);
    },
    apparatus(appviewer,targ) {
        const par = targ.closest('div.apparatus-block');
        if(!par) return;

        // TODO: deprecate lem-anchor
        const leftsel = targ.closest('.lem-anchor') ?
          '.lem-anchor' :
                '.lem-inline:not(.lem-following, .lem-anchor)';
        const rightsel = targ.closest('.lem-anchor') ? 
          '.lem-anchor' :
          ':scope > .app > .lem:not(.lem-anchor)';

        const root = par.getRootNode();
        const left = par.parentElement.querySelector('.text-block'); // or .edition?
        if(targ.dataset.loc) {
            const ignoretags = getIgnoreTags(par);
            if(root.getElementById('transbutton').lang === 'en') {
                appviewer.transliterator.revert(left);
            }
            const els = highlightCoords(targ,left,ignoretags);
            const el = Array.isArray(els[0]) ? els[0][0] : els[0];
            delayedScrollIntoView(el,targ,appviewer.state.scrollTimeout);
            if(root.getElementById('transbutton').lang === 'en') {
                appviewer.transliterator.refreshCache(left);
                appviewer.transliterator.activate(left);
            }
        }
        else {
            const allright = [...par.querySelectorAll(rightsel)];
            const pos = allright.indexOf(targ);
            const allleft = left.querySelectorAll(leftsel);
            if(allleft.length !== 0) {
               const el = allleft[pos];
               el.classList.add('highlit');
               delayedScrollIntoView(el,targ,appviewer.state.scrollTimeout);
            }
        }
    },
};

/**
 * @param {Array.<int[]>} positions - array of [start,end]
 * @param {string} lem
 * @param {DOMElement} target
 * @param {Set} ignoretags
 * @returns {Array.<Range>}
 */
const rangesFromCoords = (positions, target, ignoretags=new Set()) => {
    const realNextSibling = (walker) => {
        let cur = walker.currentNode;
        while(cur) {
            const sib = walker.nextSibling();
            if(sib) return sib;
            cur = walker.parentNode();
        }
        return null;
    };
    
    const retRanges = [];

    let curRange = document.createRange();
    positions = [...positions];
    let curPositions = positions.shift();
    
    /*
     * returns false if not finished; true if finished
     */
    const checkNode = (start, end, cur) => {
        if(!started && curPositions[0] <= end) {
            const realpos = countpos(cur.data,curPositions[0]-start);
            // TODO: if realpos === cur.data.length, move to beginning of next node
            // then if next node starts with a space, +1
            // then if the node consists only of spaces, move again to beginning of next node
            curRange.setStart(cur,realpos);
            started = true;
        }
        if(!started) return false;
        if(curPositions[1] <= end) {
            const realpos = countpos(cur.data,curPositions[1]-start);
            if(cur.data[realpos-1] === ' ')
                curRange.setEnd(cur,realpos-1);
            else
                curRange.setEnd(cur,realpos);

            retRanges.push(curRange);

            if(positions.length === 0)
                return true;

            curPositions = positions.shift();
            curRange = document.createRange();
            started = false;
            return checkNode(start,end,cur);
        }
    };
    const walker = document.createTreeWalker(target,NodeFilter.SHOW_ALL, { acceptNode() {return NodeFilter.FILTER_ACCEPT;}});
    let start = 0;
    let started = false;
    //let last;
    let cur = walker.nextNode();
    while(cur) {
        if(cur.nodeType === 1) {
            if(cur.classList.contains('choiceseg') && 
               cur !== cur.parentNode.firstChild) {

                cur = realNextSibling(walker);
                continue;
            }
            
            if(cur.classList.contains('ignored') || ignoretags.has(cur.dataset.teiname)) {
                cur = realNextSibling(walker);
                continue;
            }
        }
        
        else if(cur.nodeType === 3) {
            const nodecount = cur.data.trim().replaceAll(/[\s\u00AD]/g,'').length;
            const end = start + nodecount;
            
            const done = checkNode(start,end,cur);
            if(done) break;

            start = end;
            //last = cur;
        }
        cur = walker.nextNode();
    }
    //if(range.collapsed) range.setEnd(last,last.data.length);
    // shouldn't need this
    return retRanges;
};

const highlightrange = (range,classname = 'highlit temporary') => {
    if(range.toString().trim() === '') return; // avoid highlighting blank spaces/lines

    const lemma = document.createElement('span');
    lemma.className = classname;
    lemma.append(range.extractContents());

    range.insertNode(lemma);
    lemma.lang = lemma.parentElement.lang;
    return lemma;
};

const permalightrange = (range) => highlightrange(range,'permalit temporary');

const highlightCoords = (lem,target,ignoretags,highlightfn = highlightrange) => {
    const alignment = target.dataset.alignment?.split(',');
    const multiple = lem.dataset.loc.split(';').map(str => {
        const split = str.split(',');
        if(alignment) {
            return [matchCounts(alignment,parseInt(split[0]),'start'),
                    matchCounts(alignment,parseInt(split[1]),'end')];
        }
        return split;
    });
    const ranges = rangesFromCoords(multiple, target, ignoretags);
    return highlightRanges(ranges,target,highlightfn);
};


const markLemmata = (par = document) => {

    let lemmaid = 0;

    const markLemmaRange = range => highlightrange(range,'lem-inline');
    // TODO: this doesn't support xx,xx;xx,xx anymore 
    const doOne = (lemmata,left,ignoretags,alignment) => {
        const parsed = [...lemmata].map(el => {
            const split = el.dataset.loc.split(',');
            if(alignment) {
                return [matchCounts(alignment,parseInt(split[0]),'start'),
                        matchCounts(alignment,parseInt(split[1]),'end')];
            }
            return split;
        });
        const ranges = rangesFromCoords(parsed, left, ignoretags);
        const highlit = highlightRanges(ranges,left,markLemmaRange);
        for(const els of highlit) {
            if(Array.isArray(els)) {
                for(let n=0;n < els.length;n++) {
                    els[n].dataset.lemmaId = lemmaid; 
                    if(n > 0) els[n].classList.add('lem-following');
                }
                lemmaid = lemmaid + 1;
            }
        }
    };

    const apparati = par.querySelectorAll('div.apparatus-block');
    for(const apparatus of apparati) {

        const lemmata = apparatus.querySelectorAll(':scope > .app .lem[data-loc]');
        if(lemmata.length === 0) continue;
        const left = apparatus.parentElement.querySelector('.text-block');
        const ignoretags = getIgnoreTags(apparatus);
        const alignment = left.dataset.alignment?.split(',');
        doOne(lemmata,left,ignoretags,alignment);
    }
};

const wrongSeg = (txtnode) => {
    const ignored = txtnode.parentNode.closest('.ignored');
    if(ignored) return ignored;
    const el = txtnode.parentNode.closest('.choiceseg');
    return el && el !== el.parentNode.firstChild;
};

const matchCounts = (alignment,m,pos='start') => {
    let matchcount = 0;
    for(let n=0;n<alignment[0].length;n++) {
        if(matchcount === m) {
            if(pos === 'start' && alignment[0][n] === 'G') n = n + 1; // |vēḻa_|vēṇ|, |vēḻam|veḷ|

            const line2 = alignment[1].slice(0,n);
            const matches = [...line2].reduce((acc, cur) => cur === 'M' ?  acc + 1 : acc,0);
            return matches;
        }
        if(alignment[0][n] === 'M') matchcount = matchcount + 1;
    }
    
    // no match; go to end of the block
    const matches = [...alignment[1]].reduce((acc, cur) => cur === 'M' ?  acc + 1 : acc,0); //-1;
    // why was there -1 here??
    return matches;
};

const highlightRanges = (ranges, target, highlightfn) => {
    const ret = [];
    for(const range of ranges.toReversed()) { //TODO: toReversed() is still needed for adjacent ranges
      if(!findEls(range)) {
          const el = highlightfn(range);
          ret.push(el);
          continue;
      }

      const toHighlight = [];
      const start = (range.startContainer.nodeType === 3) ?
          range.startContainer :
          range.startContainer.childNodes[range.startOffset];

      const end = (range.endContainer.nodeType === 3) ?
          range.endContainer :
          range.endContainer.childNodes[range.endOffset-1];

      if(start.nodeType === 3 && range.startOffset !== start.length && !wrongSeg(start)) {
          const textRange = document.createRange();
          textRange.setStart(start,range.startOffset);
          textRange.setEnd(start,start.length);
          toHighlight.push(textRange);
      }
      
      const getNextNode = (n) => n.firstChild || nextSibling(n);

      for(let node = getNextNode(start); node !== end; node = getNextNode(node)) {
          if(node.nodeType === 3 && !wrongSeg(node)) {
              const textRange = document.createRange();
              textRange.selectNode(node);
              toHighlight.push(textRange);
          }
      }

      if(end.nodeType === 3 && range.endOffset > 0 && !wrongSeg(end)) {
          const textRange = document.createRange();
          textRange.setStart(end,0);
          textRange.setEnd(end,range.endOffset);
          toHighlight.push(textRange);
      }
      //const firsthighlit = highlightfn(toHighlight.shift());
      const nodearr = [];
      for(const hiNode of toHighlight) {
          const node = highlightfn(hiNode);
            if(node) nodearr.push(node); // highlightrange returns undefined if range is empty
        }
        if(nodearr.length > 1) ret.push(nodearr);
        else ret.push(nodearr[0]);
    }

    target.normalize();
    return ret;
};

const checkTemps = nodelist => {
  for(const node of nodelist)
    if(node.classList.contains('temporary'))
      return true;
  return false;
};

const unhighlight = (targ,transliterator) => {
  const root = targ.getRootNode();
  let highlit = root.querySelectorAll('.highlit');
  if(highlit.length === 0) return;

  targ = targ ? targ.closest('div.wide') : highlit[0].closest('div.wide');
  const par = targ.querySelector('.text-block'); // or .edition?
  if(!par) return;
 
  if(checkTemps(highlit) === false) { // no need to do fancy stuff
    for(const h of highlit)
      h.classList.remove('highlit');
    return;
  }

  if(root.getElementById('transbutton').lang === 'en') {
    transliterator.revert(par);
    highlit = root.querySelectorAll('.highlit'); // in case things changed (via jiggle)
  }
  
  for(const h of highlit) {
    if(h.classList.contains('temporary')) {
      while(h.firstChild)
        h.after(h.firstChild);
      h.remove();
    }
    else h.classList.remove('highlit');
  }

  par.normalize();
  transliterator.refreshCache(par);

  if(root.getElementById('transbutton').lang === 'en')
    transliterator.activate(par);
};
/*
const unpermalight = () => {
    const highlit = document.querySelectorAll('.permalit');
    if(highlit.length === 0) return;
    
    const targ = highlit[0].closest('div.wide');
    const par = targ.querySelector('.text-block'); // or .edition?
    if(!par) return;
    if(document.getElementById('transbutton').lang === 'en') {
        Transliterate.revert(par);
    }
    for(const h of highlit) {
        if(h.classList.contains('temporary')) {
            while(h.firstChild)
                h.after(h.firstChild);
            h.remove();
        }
        else h.classList.remove('permalit');
    }
    par.normalize();
    Transliterate.refreshCache(par);
    if(document.getElementById('transbutton').lang === 'en') {
        Transliterate.activate(par);
    }
};
*/
const switchReading = el => {
    if(el.querySelector('.rdg-alt')) return;
    const par = el.closest('.lem') || el.closest('.rdg');
    const id = el.dataset.id;
    const rdgalt = par.querySelector(`.rdg-alt[data-wit~="${id}"]`).cloneNode(true);
    rdgalt.style.display = 'inline';
    el.appendChild(rdgalt);
};

const restoreReading = (par,appviewer) => {
    clearTimeout(appviewer.state.switchReadingTimeout);
    par.querySelector('.rdg-alt')?.remove();
};

const Events = { 
    docMouseover(appviewer,e) {
        const lem_inline = e.target.closest('.lem-inline');
        if(lem_inline) {
            highlight.inline(appviewer,lem_inline);
            return;
        }
        const root = e.target.getRootNode();
        const msid = e.target.closest('.mshover');
        if(msid) {
            clearTimeout(appviewer.state.switchReadingTimeout);
            appviewer.state.switchReadingTimeout = setTimeout(() => {
                switchReading(msid);
            },350);
            msid.addEventListener('mouseleave',restoreReading.bind(null,msid,appviewer),{once: true});
        }
        const lem = e.target.closest('.rdg-text')?.closest('.lem');
        if(lem) {
            highlight.apparatus(appviewer,lem);
            return;
        }
        // TODO: deprecate lem-anchor
        const lem_anchor = e.target.closest('.lem.lem-anchor');
        if(lem_anchor) {
            highlight.apparatus(appviewer,lem_anchor);
            return;
        }
        const anchor = e.target.closest('.anchor');
        if(anchor) {

            const idnotes = root.querySelectorAll(`[data-target='#${anchor.id}']`);
            const numnotes = anchor.closest('.wide').querySelectorAll(`.anchored-note[data-n='${anchor.dataset.n}']`);
            const notes = [...idnotes,...numnotes];
            if(notes.length > 0) {
              for(const note of notes) {
                anchor.classList.add('highlit');
                note.classList.add('highlit');
                anchor.addEventListener('mouseout',() => {
                    anchor.classList.remove('highlit');
                    note.classList.remove('highlit');
                },{once: true});
                delayedScrollIntoView(note,anchor,appviewer.state.scrollTimeout);
              }
          }
        }

        const note = e.target.closest('.anchored-note');
        if(note) {
            const anchor = note.dataset.target ? root.getElementById(note.dataset.target.replace(/^#/,'')) : note.closest('.wide').querySelector(`.anchor[data-n='${note.dataset.n}']`);;
            if(anchor) {
                anchor.classList.add('highlit');
                note.classList.add('highlit');
                note.addEventListener('mouseout',() => {
                    anchor.classList.remove('highlit');
                    note.classList.remove('highlit');
                },{once: true});
                delayedScrollIntoView(anchor,note);
            }
        }
    },

    docMouseout(appviewer,e) {
        if(e.target.closest('.lem') ||
           e.target.closest('.lem-inline'))
            unhighlight(e.target,appviewer.transliterator);
    },
    docClick(appviewer,e) {
        const msid = e.target.closest('.mshover');
        if(msid) restoreReading.bind(null,msid,appviewer);
    },
    toggleApparatus(e) {
        const root = e.target.getRootNode();
        const apparatussvg = root.getElementById('apparatussvg');
        const translationsvg = root.getElementById('translationsvg');
        const apparati = root.querySelectorAll('.apparatus-block');

        if(!translationsvg.checkVisibility()) {
            for(const apparatus of apparati) {
                //apparatus.previousElementSibling.style.width = '60%';
                apparatus.parentNode.querySelector('.edition').classList.remove('nolemmata');
                const translation = apparatus.parentNode.querySelector('.translation');
                if(translation) translation.classList.add('hidden');
                apparatus.classList.remove('hidden');
            }
            apparatussvg.style.display = 'none';
            translationsvg.style.display = 'block';
            translationsvg.parentNode.dataset.anno = 'translation';
        }
        else {
            for(const apparatus of apparati) {
                //apparatus.previousElementSibling.style.width = 'unset';
                apparatus.parentNode.querySelector('.edition').classList.add('nolemmata');
                const translation = apparatus.parentNode.querySelector('.translation');
                if(translation) translation.classList.remove('hidden');
                apparatus.classList.add('hidden');
            }
            translationsvg.style.display = 'none';
            apparatussvg.style.display = 'block';
            translationsvg.parentNode.dataset.anno = 'apparatus of variants';
        }
    }
};

/* take <anchor>s with @xml:id and change them to <anchor>s with @n */
const renumberNotes = (root = document) => {
  let n = 1;
  for(const anchor of root.querySelectorAll('.anchor')) {
    if(anchor.dataset.n === n) {
      n = n + 1;
      continue;
    }
    const id = anchor.id;
    if(!id) continue;
    const notes = root.querySelectorAll(`.anchored-note[data-target="#${id}"]`);
    anchor.dataset.n = n;
    //anchor.removeAttribute('id');
    for(const note of notes) {
      note.dataset.n = n;
      //note.removeAttribute('data-target');
    }
    n = n + 1;
  }
};

class ApparatusViewer {
    constructor(root = document) {
      this.uuid = crypto.randomUUID();
      this.state = {
        scrollTimeout: null,
        switchReadingTimeout: null
      };

      root.addEventListener('mouseover',Events.docMouseover.bind(null,this));
      root.addEventListener('mouseout',Events.docMouseout.bind(null,this));
      root.addEventListener('click',Events.docClick.bind(null,this));
    
      const params = new URLSearchParams(window.location.search);
      if(params.has('negative')) {
        for(const teitext of root.querySelectorAll('.teitext'))
          teitext.classList.add('negapp');
      }

      const apparatusbutton = root.querySelector('#apparatusbutton');
      if(apparatusbutton) {
          apparatusbutton.addEventListener('click',Events.toggleApparatus);
          if(root.querySelector('.apparatus-block.hidden'))
              apparatusbutton.style.display = 'block';
      }

      renumberNotes(root);

      if(!params.has('nounderline')) markLemmata(root);

      // listen for refresh events
      const bc = new BroadcastChannel('apparatus');
      let taken = false;
      // TODO: just set this.uuid after receiving the first message instead of setting the taken variable
      bc.addEventListener('message', e => {
          if(e.data.uuid === this.uuid) {
            if(e.data.shutdown === true) {
              bc.close();
              return;
            }
            if(params.has('nounderline')) return;
            if(e.data.hasOwnProperty('id'))
              markLemmata(root.querySelector(`*[id="${e.data.id}"]`));
            else
              markLemmata(root);
          }
          if(!taken && e.data.uuid === null) {
            bc.postMessage({uuid: this.uuid});
            taken = true;
          }
      });
  }
  setTransliterator(obj) {
    this.transliterator = obj;
  } 
};

export { ApparatusViewer, renumberNotes };
