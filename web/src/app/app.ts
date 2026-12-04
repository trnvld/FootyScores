import { Component, signal } from '@angular/core';

@Component({
  selector: 'fs-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('FootyScores');
}
