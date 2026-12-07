export const SAMPLE_DRUM_FILE_NAME = 'groove-exemplo-4-compassos.musicxml';

/**
 * Groove didático de 4 compassos em 4/4 a 100 BPM para testar leitura de partitura
 * e extração da ScoreTimeline sem precisar importar um arquivo externo.
 */
export const SAMPLE_DRUM_MUSICXML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work>
    <work-title>Groove Rock Básico (Exemplo)</work-title>
  </work>
  <identification>
    <creator type="composer">RealDrums</creator>
  </identification>
  <part-list>
    <score-part id="P1">
      <part-name>Bateria</part-name>
      <part-abbreviation>Bat.</part-abbreviation>
      <score-instrument id="P1-I36">
        <instrument-name>Bumbo</instrument-name>
      </score-instrument>
      <score-instrument id="P1-I38">
        <instrument-name>Caixa</instrument-name>
      </score-instrument>
      <score-instrument id="P1-I41">
        <instrument-name>Surdo</instrument-name>
      </score-instrument>
      <score-instrument id="P1-I42">
        <instrument-name>Chimbal Fechado</instrument-name>
      </score-instrument>
      <score-instrument id="P1-I45">
        <instrument-name>Tom Médio</instrument-name>
      </score-instrument>
      <score-instrument id="P1-I46">
        <instrument-name>Chimbal Aberto</instrument-name>
      </score-instrument>
      <score-instrument id="P1-I48">
        <instrument-name>Tom Agudo</instrument-name>
      </score-instrument>
      <score-instrument id="P1-I49">
        <instrument-name>Crash</instrument-name>
      </score-instrument>
      <midi-instrument id="P1-I36">
        <midi-channel>10</midi-channel>
        <midi-program>1</midi-program>
        <midi-unpitched>37</midi-unpitched>
      </midi-instrument>
      <midi-instrument id="P1-I38">
        <midi-channel>10</midi-channel>
        <midi-program>1</midi-program>
        <midi-unpitched>39</midi-unpitched>
      </midi-instrument>
      <midi-instrument id="P1-I41">
        <midi-channel>10</midi-channel>
        <midi-program>1</midi-program>
        <midi-unpitched>42</midi-unpitched>
      </midi-instrument>
      <midi-instrument id="P1-I42">
        <midi-channel>10</midi-channel>
        <midi-program>1</midi-program>
        <midi-unpitched>43</midi-unpitched>
      </midi-instrument>
      <midi-instrument id="P1-I45">
        <midi-channel>10</midi-channel>
        <midi-program>1</midi-program>
        <midi-unpitched>46</midi-unpitched>
      </midi-instrument>
      <midi-instrument id="P1-I46">
        <midi-channel>10</midi-channel>
        <midi-program>1</midi-program>
        <midi-unpitched>47</midi-unpitched>
      </midi-instrument>
      <midi-instrument id="P1-I48">
        <midi-channel>10</midi-channel>
        <midi-program>1</midi-program>
        <midi-unpitched>49</midi-unpitched>
      </midi-instrument>
      <midi-instrument id="P1-I49">
        <midi-channel>10</midi-channel>
        <midi-program>1</midi-program>
        <midi-unpitched>50</midi-unpitched>
      </midi-instrument>
    </score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>2</divisions>
        <time>
          <beats>4</beats>
          <beat-type>4</beat-type>
        </time>
        <clef>
          <sign>percussion</sign>
          <line>2</line>
        </clef>
      </attributes>
      <direction placement="above">
        <direction-type>
          <metronome>
            <beat-unit>quarter</beat-unit>
            <per-minute>100</per-minute>
          </metronome>
        </direction-type>
        <sound tempo="100"/>
      </direction>
      <!-- Tempo 1: Crash + Bumbo -->
      <note>
        <unpitched><display-step>A</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I49"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I36"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <!-- Tempo 2: Chimbal + Caixa -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I38"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <!-- Tempo 3: Chimbal + Bumbo -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I36"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <!-- Tempo 4: Chimbal + Caixa -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I38"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
    </measure>
    <measure number="2">
      <!-- Tempo 1: Chimbal + Bumbo -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I36"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <!-- Tempo 2: Chimbal + Caixa -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I38"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <!-- Tempo 3: Chimbal + Bumbo -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I36"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I36"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <!-- Tempo 4: Chimbal + Caixa e Chimbal Aberto no 4e -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I38"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I46"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>circle-x</notehead>
      </note>
    </measure>
    <measure number="3">
      <!-- Tempo 1: Chimbal + Bumbo -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I36"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <!-- Tempo 2: Chimbal + Caixa -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I38"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <!-- Tempo 3: Chimbal + Bumbo -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I36"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <!-- Tempo 4: Chimbal + Caixa -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I38"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
    </measure>
    <measure number="4">
      <!-- Tempo 1: Chimbal + Bumbo -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I36"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <!-- Tempo 2: Chimbal + Caixa -->
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <note>
        <chord/>
        <unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I38"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>G</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I42"/>
        <voice>1</voice>
        <type>eighth</type>
        <notehead>x</notehead>
      </note>
      <!-- Tempo 3: Virada Caixa + Tom Agudo -->
      <note>
        <unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I38"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>E</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I48"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <!-- Tempo 4: Virada Tom Médio + Surdo -->
      <note>
        <unpitched><display-step>D</display-step><display-octave>5</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I45"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
      <note>
        <unpitched><display-step>A</display-step><display-octave>4</display-octave></unpitched>
        <duration>1</duration>
        <instrument id="P1-I41"/>
        <voice>1</voice>
        <type></type>
  <notehead>normal</notehead>
</note>
    </measure>
  </part>
</score-partwise>
`;

/** Retorna os bytes UTF-8 da partitura MusicXML de exemplo embutida. */
export function getSampleDrumScoreBytes(): Uint8Array {
  return new TextEncoder().encode(SAMPLE_DRUM_MUSICXML);
}
