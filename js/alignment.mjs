import { parseXML, XSLTransform } from './utils.mjs';
import Smits from './jsphylosvg-custom.mjs';

const alignmentXSLT = `<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform" xmlns:x="http://www.tei-c.org/ns/1.0" exclude-result-prefixes="x">
<xsl:output method="html"/>
<xsl:template match="x:teiCorpus">
    <xsl:element name="table"><xsl:apply-templates/></xsl:element>
</xsl:template>
<xsl:template match="x:teiHeader"/>
<xsl:template match="x:TEI">
    <xsl:apply-templates/>
</xsl:template>
<xsl:template match="x:text">
    <xsl:element name="tr">
        <xsl:element name="th">
            <xsl:variable name="n" select="../@n"/>
            <xsl:variable name="abbr" select="//x:witness[@xml:id=$n]/x:abbr"/>
            <xsl:choose>
                <xsl:when test="$abbr">
                    <xsl:value-of select="$abbr"/>
                </xsl:when>
                <xsl:otherwise>
                    <xsl:value-of select="$n"/>
                </xsl:otherwise>
            </xsl:choose>
        </xsl:element>
        <xsl:apply-templates/>
    </xsl:element>
</xsl:template>
<xsl:template match="x:cl">
    <xsl:apply-templates/>
</xsl:template>
<xsl:template match="x:w">
    <xsl:element name="td">
        <xsl:attribute name="data-n"><xsl:value-of select="@n"/></xsl:attribute>
        <xsl:choose>
            <xsl:when test="parent::x:cl">
                <xsl:choose>
                    <xsl:when test="position() = '1'">
                        <xsl:attribute name="class">lemma group-start</xsl:attribute>
                    </xsl:when>
                    <xsl:when test="position() = last()">
                        <xsl:attribute name="class">lemma group-end</xsl:attribute>
                    </xsl:when>
                    <xsl:otherwise>
                        <xsl:attribute name="class">lemma group-internal</xsl:attribute>
                    </xsl:otherwise>
                </xsl:choose>
            </xsl:when>
            <xsl:otherwise>
                <xsl:attribute name="class">lemma</xsl:attribute>
            </xsl:otherwise>
        </xsl:choose>
        <xsl:if test="@lemma">
            <xsl:attribute name="data-normal"><xsl:value-of select="@lemma"/></xsl:attribute>
        </xsl:if>
        <xsl:apply-templates/>
    </xsl:element>
</xsl:template>
</xsl:stylesheet>`;

const killViewer = e => {
    if(!e.target.closest('#alignment-viewer'))
        e.target.getRootNode().getElementById('blackout').remove();
};

const viewerMouseover = e => {
    const targ = e.target.closest('.lemma');
    if(!targ) return;
   
    const reading = targ.dataset.normal || targ.textContent;
    const table = e.target.getRootNode().getElementById('alignment-viewer').querySelector('table');
    const highlit = table.querySelectorAll('.highlit, .lightlit');
    for(const h of highlit)
        h.classList.remove('highlit','lightlit');
    const ns = table.querySelectorAll(`.lemma[data-n="${targ.dataset.n}"]`);
    for(const n of ns) {
        const nreading = n.dataset.normal || n.textContent;
        if(reading === nreading)
            n.classList.add('highlit');
        else
            n.classList.add('lightlit');
    }

};

const replaceHeaders = (listWit,doc) => {
  for(const th of doc.querySelectorAll('th')) {
    const siglum = th.textContent;
    const wit = listWit.querySelector(`.witness[data-id="${siglum}"]`);
    if(wit) {
        const abbr = wit.querySelector('.msid');
        const abbrcopy = abbr.cloneNode(true);
        abbrcopy.dataset.id = siglum;
        while(th.firstChild) th.firstChild.remove();
        th.appendChild(abbrcopy);
    }
  }
};

const rearrangeWits = (listWit, xmldoc) => {
  const ids = [...listWit.querySelectorAll('.witness')].map(w => w.dataset.id);
  const teiCorpus = xmldoc.querySelector('teiCorpus');
  for(const id of ids) {
    const tei = xmldoc.querySelector(`TEI[n="${id}"]`);
    if(!tei) continue;
    teiCorpus.appendChild(tei);
  }
};

class AlignmentViewer {
  constructor(doc,alignmentHandler=undefined,treeHandler=undefined) {
    this.document = doc || document;
    this.alignmentHandler = alignmentHandler;
    this.treeHandler = treeHandler;
  }
  async show(url,tohighlight) {
    const resp = this.alignmentHandler ?
      await this.alignmentHandler(url) :
      await fetch(url);
    const xdoc = parseXML(await resp.text());
    this.showXML(xdoc,tohighlight);
  }
  async showXML(xdoc,tohighlight) {
    const blackout = document.createElement('div');
    blackout.id = 'blackout';
    const viewer = document.createElement('div');
    viewer.id='alignment-viewer';

    const article = document.createElement('article');
    viewer.appendChild(article);
    await this.makeTabs(viewer);

    const listWit = this.document.querySelector('div.listWit');
    rearrangeWits(listWit,xdoc);
    const xsheet = parseXML(alignmentXSLT);
    const hdoc = await XSLTransform(xsheet, xdoc);

    replaceHeaders(listWit,hdoc);
    const table = document.adoptNode(hdoc.querySelector('table'));
    table.dataset.tab = 'alignment';
    article.appendChild(table);
    blackout.append(viewer);
    const body = this.document.body || this.document;
    body.append(blackout);
    blackout.addEventListener('click',killViewer);

    if(tohighlight?.edsiglum !== undefined) {
      const msid = table.querySelector(`.msid[data-id="${tohighlight.edsiglum}"]`);
      const cells = msid.closest('tr').querySelectorAll('td');
      let count = 0;
      let firstn, lastn;
      const start = parseInt(tohighlight.start);
      const end = parseInt(tohighlight.end);
      for(const cell of cells) {
        const cellstart = count;
        const cellend = count + cell.textContent.replaceAll(/\s/g,'').length;
        if(firstn === undefined && (start >= cellstart && start < cellend))
          firstn = parseInt(cell.dataset.n);
        if(firstn !== undefined && (end > cellstart && end <= cellend)) {
          lastn = parseInt(cell.dataset.n);
          break;
        }
        count = cellend;
      }
      let firstcell;
      for(let n=firstn;n<=lastn;n++) {
        const ns = table.querySelectorAll(`.lemma[data-n="${n}"]`);
        for(const n of ns) {
          if(!firstcell) firstcell = n;
          n.classList.add('highlit');
        }
      }
      firstcell.scrollIntoView({behavior: 'smooth',inline: 'center'});
    }
    else
      table.addEventListener('mouseover',viewerMouseover);
  }
  async makeTabs(viewer) {
    const trees = await this.getTrees();
    const article = viewer.firstChild;
    if(trees.size > 0) {
      const nav = document.createElement('nav');
      const aligntab = document.createElement('div');
      aligntab.append('Alignment');
      aligntab.dataset.tab = 'alignment';
      aligntab.className = 'selected';
      nav.appendChild(aligntab);
      for(const label of trees.keys()) {
        const treetab = document.createElement('div');
        treetab.append(label);
        treetab.dataset.tab = label;
        nav.appendChild(treetab);
        const treearticle = document.createElement('div');
        treearticle.dataset.tab = label;
        treearticle.className = 'hidden';
        article.appendChild(treearticle);
      }
      viewer.insertBefore(nav,article);
      nav.addEventListener('click',this.switchTabs.bind(this,viewer,trees));
    }
  }
  async getTrees() {
    if(this.treeHandler)
      return this.treeHandler();
    else {
      const ret = new Map();
      const treelist = this.document.querySelectorAll('.listRelation.trees .relation');
      for(const tree of treelist) {
        const res = await fetch(tree.dataset.source);
        if(res.ok) ret.set(tree.dataset.name, await res.text());
      }
      return ret;
    }
  }
  switchTabs(viewer,trees,e) {
    const par = e.target.closest('div');
    if(par.classList.contains('.selected')) return;
    if(!par.dataset.hasOwnProperty('tab')) return;

    for(const child of par.closest('nav').children) {
      if(child.dataset.tab === par.dataset.tab)
        child.classList.add('selected');
      else
        child.classList.remove('selected');
    }

    for(const child of viewer.querySelector('article').children) {
      if(child.dataset.tab !== par.dataset.tab) {
        child.classList.add('hidden');
        continue;
      }

      child.classList.remove('hidden');

      if(child.dataset.tab !== 'alignment') {
        if(child.querySelector('svg')) continue;
        const str = trees.get(child.dataset.tab);
        Smits.PhyloCanvas.Render.Style.line.stroke = 'rgb(162,164,170)';
        new Smits.PhyloCanvas(
          {nexml: str, fileSource: false},
          child,
          window.innerWidth*.6,window.innerHeight*.8
        ); 
        this.replaceLabels(child.querySelector('svg'));
      }
    }
  }
  replaceLabels(svg) {
    const msids = new Map([...this.document.querySelector('.listWit').querySelectorAll('.witness')].map(el => {
      return [el.dataset.id,el];
    }));
    const rows = new Map([...svg.closest('#alignment-viewer').querySelectorAll('table tr')].map(tr => [tr.querySelector('.msid').dataset.id,tr]));

    for(const txt of svg.querySelectorAll('text')) {
      const newEl = document.createElement('div');
      newEl.setAttribute('class','tree-div');
      newEl.style.position = 'absolute';
      const offleft = parseInt(txt.getAttribute('x')) - 5;
      const offtop = parseInt(txt.getAttribute('y')) - 10;
      newEl.style.left = offleft + 'px';
      newEl.style.top = offtop + 'px';

      const key = txt.textContent.trim();
      const witness = msids.get(key);
      const label = witness?.querySelector('.msid').innerHTML || key;

      const newkey = rows.has(key) ? key : 
        findPar(rows,witness) || key;
      newEl.setAttribute('data-key',newkey);

      const row = rows.get(newkey);
      const content = row ? [...row.querySelectorAll('td.highlit')].map(td => {
          return {normal: td.dataset.normal || td.textContent, text: td.textContent};
        }) : 
        undefined;
      const normal = row ? ' data-normal="' + content.map(c => c.normal).join('') + '"' : '';
      let text = row ? content.map(c => c.text).join('') : '';
      if(row && text === '') text = '<span class="gapblock"></span>';
      newEl.innerHTML = `<span class="msid">${label}</span><span class="tree-lemma"${normal}>${text}</span>`

      svg.parentNode.appendChild(newEl);
      txt.remove();
    }
  }
};

const findPar = (rows, witness) => {
  if(!witness) return undefined;
  let par = witness.parentNode.closest('.witness');
  while(par) {
    if(rows.has(par.dataset.id)) return par.dataset.id;
    par = par.parentNode.closest('.witness');
  }
  return undefined;
};

export default AlignmentViewer;
