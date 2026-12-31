import { parseXML, XSLTransform } from './utils.mjs';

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
    constructor(doc,alignmentHandler=undefined) {
      this.document = doc || document;
      this.alignmentHandler = alignmentHandler;
    }
    async show(url,tohighlight) {
      const resp = this.alignmentHandler ?
        await this.alignmentHandler(url) :
        await fetch(url);
      const xdoc = parseXML(await resp.text());
      this.showXML(xdoc,tohighlight);
    }
    async showXML(xdoc,tohighlight) {
      const listWit = this.document.querySelector('div.listWit');
      rearrangeWits(listWit,xdoc);
      const xsheet = parseXML(alignmentXSLT);
      const hdoc = await XSLTransform(xsheet, xdoc);
      const blackout = document.createElement('div');
      blackout.id = 'blackout';
      const viewer = document.createElement('div');
      viewer.id='alignment-viewer';
      replaceHeaders(listWit,hdoc);
      viewer.append(hdoc.querySelector('table'));
      blackout.append(viewer);
      const body = this.document.body || this.document;
      body.append(blackout);
      blackout.addEventListener('click',killViewer);

      if(tohighlight?.edsiglum !== undefined) {
        const table = viewer.querySelector('table');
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
        viewer.addEventListener('mouseover',viewerMouseover);
    }
};

export default AlignmentViewer;
