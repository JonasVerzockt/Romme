// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Expert level (online only): the computer opponents of this level rate imagined tables with a
 * small neural network (core `valuenet.ts`). The network ships with the server
 * (`expert-net.json`, with the recipe it was trained by); operators can train their own
 * (training/README.md) and set it with ROMME_EXPERT_WEIGHTS, or turn the level off with "off".
 */
import { readFileSync } from 'node:fs';
import { play } from '@romme/core';
import bundled from './expert-net.json';

export interface ExpertSetup {
  /** Bot levels offered at online tables of this server (reported in /info). */
  levels: play.BotLevel[];
  /** Where the network came from, for the log. */
  source: 'bundled' | 'file' | 'off';
}

/**
 * Sets the network for expert bots. `weightsFile`: null = the bundled network, "off" = no expert
 * level, else a JSON file written by training/train.py. A file that cannot be used is an error.
 */
export function setupExpert(weightsFile: string | null): ExpertSetup {
  if (weightsFile === 'off') {
    play.setExpertNet(null);
    return { levels: [...play.BOT_LEVELS], source: 'off' };
  }
  const weights = (weightsFile ? JSON.parse(readFileSync(weightsFile, 'utf8')) : bundled) as play.ValueNetWeights;
  // Throws for weights of another feature version or the wrong size.
  play.setExpertNet(play.valueNet(weights));
  return { levels: [...play.ONLINE_BOT_LEVELS], source: weightsFile ? 'file' : 'bundled' };
}
